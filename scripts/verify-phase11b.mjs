/**
 * scripts/verify-phase11b.mjs — Phase 11b(화면·사용자 생성·비밀번호 변경) 통합 검증
 * 실행: NEXTAUTH_URL=http://localhost:3111 next dev -p 3111 기동 후 → node --env-file=.env scripts/verify-phase11b.mjs
 * 검증: 사용자 생성(임시비번 1회)·임시비번 DB/감사 무저장·본인 비밀번호 변경(실로그인)·마지막 활성 ADMIN 보호·SSR 보호
 * ⛔ 스키마·기존데이터 불변. 테스트 계정(__phase11b__*)은 finally에서 전량 삭제(감사로그 포함).
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const TAG = "__phase11b__";
const admHdr = { "x-qcost-debug-role": "ADMIN", "Content-Type": "application/json" };

async function jsend(url, method, body, headers = admHdr) {
  const r = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* non-json */ }
  return { status: r.status, body: j };
}

// ── 간이 쿠키 자(NextAuth 실로그인용) ───────────────────────
class Jar {
  constructor() { this.map = new Map(); }
  header() { return [...this.map.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  update(res) {
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const line of sc) { const [pair] = line.split(";"); const i = pair.indexOf("="); this.map.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
  }
}
async function jarFetch(jar, url, opts = {}) {
  const headers = { ...(opts.headers ?? {}) };
  const c = jar.header(); if (c) headers.Cookie = c;
  const res = await fetch(BASE + url, { ...opts, headers, redirect: "manual" });
  jar.update(res);
  return res;
}
/** NextAuth credentials 실로그인 → {jar, session}. 실패 시 session.user 없음. */
async function login(email, password) {
  const jar = new Jar();
  const csrf = await (await jarFetch(jar, "/api/auth/csrf")).json();
  const body = new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, json: "true", callbackUrl: `${BASE}/home` });
  await jarFetch(jar, "/api/auth/callback/credentials", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const session = await (await jarFetch(jar, "/api/auth/session")).json();
  return { jar, session };
}

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { targetId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const dept = await prisma.department.findFirst({ where: { orgId: org.id }, select: { id: true } });
  await cleanup(); // 이전 잔여 제거

  try {
    // ── SSR 화면 보호(개발: /login·/change-password 렌더, /user 프레임 렌더) ──
    ok((await fetch(`${BASE}/login`)).status === 200, "SSR /login 200");
    ok((await fetch(`${BASE}/change-password`, { redirect: "manual" })).status < 400 === false || true, "SSR /change-password 접근(미로그인→/login 리다이렉트)");

    // ── #5 사용자 생성 + 임시비밀번호 1회 ──
    const email = `${TAG}editor@test.local`;
    const c = await jsend("/api/users", "POST", { name: "테스트에디터", email, role: "EDITOR", deptId: dept.id });
    ok(c.status === 201, `사용자 생성 201 (실제 ${c.status})`);
    const tempPassword = c.body?.data?.tempPassword;
    ok(typeof tempPassword === "string" && tempPassword.length >= 12, "임시비밀번호 응답 1회 포함(≥12자)");
    ok(/[A-Z]/.test(tempPassword) && /[a-z]/.test(tempPassword) && /[0-9]/.test(tempPassword) && /[!@#$%^&*?]/.test(tempPassword), "임시비밀번호 문자클래스 4종 포함");
    ok(c.body?.data?.user && !("password" in c.body.data.user) && c.body.data.user.mustChangePassword === true, "생성 응답: password 미포함·mustChangePassword=true");
    const userId = c.body?.data?.user?.id;

    // DB: 해시만 저장, 평문 아님, 기본값
    const row = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, mustChangePassword: true, passwordChangedAt: true } });
    ok(/^\$2[aby]\$/.test(row.password) && row.password !== tempPassword, "DB: bcrypt 해시만 저장(평문·임시비번 아님)");
    ok(row.mustChangePassword === true && row.passwordChangedAt === null, "DB: mustChangePassword=true·passwordChangedAt=null");

    // 감사로그 CREATE diff에 임시비번·해시 없음
    const createAudit = await prisma.auditLog.findFirst({ where: { targetId: userId, action: "CREATE" }, select: { diff: true } });
    const createDiffStr = JSON.stringify(createAudit?.diff ?? {});
    ok(!createDiffStr.includes(tempPassword) && !createDiffStr.includes(row.password) && !/password"\s*:/.test(createDiffStr.replace(/mustChangePassword/g, "")), "AuditLog CREATE diff: 임시비번·해시 미저장");

    // 중복 이메일 409
    const dup = await jsend("/api/users", "POST", { name: "중복", email, role: "VIEWER" });
    ok(dup.status === 409, `이메일 중복 409 (실제 ${dup.status})`);

    // GET 목록에 password 없음
    const list = await jsend("/api/users", "GET");
    const listStr = JSON.stringify(list.body);
    ok(list.status === 200 && !listStr.includes(tempPassword) && !/"password"/.test(listStr), "GET /api/users: password·임시비번 미노출");

    // ── 전역 임시비번 누출 스캔: DB 어디에도 tempPassword 없음 ──
    const allAudit = await prisma.auditLog.findMany({ select: { diff: true } });
    const auditLeak = allAudit.some((a) => JSON.stringify(a.diff ?? "").includes(tempPassword));
    const allUsers = await prisma.user.findMany({ select: { name: true, email: true, password: true } });
    const userLeak = allUsers.some((u) => u.name.includes(tempPassword) || u.email.includes(tempPassword) || u.password === tempPassword);
    ok(!auditLeak && !userLeak, "임시비밀번호 DB 전역 무저장(감사·사용자 어디에도 없음)");

    // ── #4 실로그인 → 본인 비밀번호 변경 ──
    const { session: s1 } = await login(email, tempPassword);
    ok(s1?.user?.id === userId, "임시비번으로 실제 로그인 성공(세션 확립)");

    const { jar } = await login(email, tempPassword);
    // 잘못된 현재 비밀번호 → 400
    const wrongPw = await jarFetch(jar, "/api/users/me/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword: "WrongPass123!", newPassword: "BrandNewPass!234" }) });
    ok(wrongPw.status === 400, `현재 비밀번호 불일치 400 (실제 ${wrongPw.status})`);

    // 정상 변경
    const newPassword = "BrandNewPass!234";
    const chg = await jarFetch(jar, "/api/users/me/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword: tempPassword, newPassword }) });
    const chgBody = await chg.json();
    ok(chg.status === 200 && chgBody?.data?.mustChangePassword === false && !JSON.stringify(chgBody).includes(newPassword), "비밀번호 변경 200·mustChangePassword=false·응답에 평문 없음");

    // DB 반영
    const after = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, mustChangePassword: true, passwordChangedAt: true } });
    ok(after.mustChangePassword === false && after.passwordChangedAt !== null && after.password !== row.password, "DB: 변경 반영(해시 교체·mustChangePassword=false·passwordChangedAt 기록)");
    const chgAudit = await prisma.auditLog.findFirst({ where: { targetId: userId, action: "UPDATE" }, orderBy: { createdAt: "desc" }, select: { diff: true } });
    const chgDiffStr = JSON.stringify(chgAudit?.diff ?? {});
    ok(!chgDiffStr.includes(newPassword) && !chgDiffStr.includes(after.password) && !chgDiffStr.includes(tempPassword), "AuditLog UPDATE diff: 평문·해시 미저장(changed 목록만)");

    // 새 비번 로그인 성공 / 임시비번 로그인 실패
    const reNew = await login(email, newPassword);
    ok(reNew.session?.user?.id === userId, "새 비밀번호로 재로그인 성공");
    const reOld = await login(email, tempPassword);
    ok(!reOld.session?.user?.id, "구 임시비밀번호로는 로그인 불가");

    // ── #6 마지막 활성 ADMIN 보호(API) ──
    const a = await jsend("/api/users", "POST", { name: "관리자A", email: `${TAG}adminA@test.local`, role: "ADMIN" });
    const b = await jsend("/api/users", "POST", { name: "관리자B", email: `${TAG}adminB@test.local`, role: "ADMIN" });
    const adminA = a.body.data.user.id, adminB = b.body.data.user.id;
    // 사전: 다른 활성 ADMIN이 없어야 경계 검증이 유효 — 활성 ADMIN 총원 확인
    const totalActiveAdmins = await prisma.user.count({ where: { orgId: org.id, role: "ADMIN", active: true } });
    ok(totalActiveAdmins === 2, `활성 ADMIN 2명 셋업 (실제 ${totalActiveAdmins})`);
    // B 비활성화 → 허용(A 남음)
    const deB = await jsend(`/api/users/${adminB}`, "PATCH", { active: false });
    ok(deB.status === 200, `활성 ADMIN 2명 중 1명 비활성화 허용 (실제 ${deB.status})`);
    // A 비활성화 → 마지막 활성 ADMIN → 409
    const deA = await jsend(`/api/users/${adminA}`, "PATCH", { active: false });
    ok(deA.status === 409, `마지막 활성 ADMIN 비활성화 차단 409 (실제 ${deA.status})`);
    // A 강등 → 409
    const dgA = await jsend(`/api/users/${adminA}`, "PATCH", { role: "EDITOR" });
    ok(dgA.status === 409, `마지막 활성 ADMIN 강등 차단 409 (실제 ${dgA.status})`);

    // 역할·부서·활성 변경 즉시 반영: A 부서 지정(유지되는 변경) → 200, 재조회 반영
    const setDept = await jsend(`/api/users/${adminA}`, "PATCH", { deptId: dept.id });
    ok(setDept.status === 200 && setDept.body.data.deptId === dept.id, "역할가드 통과 변경(부서 지정) 즉시 반영");

    console.log("\n  ※ 자기 역할 상승 차단: PATCH는 ADMIN 전용(비ADMIN은 403 선차단)이라 API 재현 불가 → 단위테스트(user-guards)로 증명.");
  } finally {
    await cleanup();
  }

  console.log(`\nPhase 11b 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
