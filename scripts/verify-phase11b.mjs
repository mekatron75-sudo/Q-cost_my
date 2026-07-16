/**
 * scripts/verify-phase11b.mjs — Phase 11b(사용자 생성·비밀번호 변경·가드) 통합 검증 (실로그인 기반, 11c 갱신)
 * 실행: NEXTAUTH_URL=http://localhost:3111 next dev -p 3111 기동 후 → node --env-file=.env scripts/verify-phase11b.mjs
 * 검증: 사용자 생성(임시비번 1회)·임시비번 DB/감사 무저장·본인 비밀번호 변경(실로그인)·마지막 활성 ADMIN 보호
 * ⛔ 스키마·기존데이터 불변. 테스트 계정(__phase11b__*)은 finally에서 전량 삭제. 개발용 우회 헤더 미사용.
 */
import { PrismaClient } from "@prisma/client";
import { login, jarJson, seedUser } from "./_authHelper.mjs";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const TAG = "__phase11b__";
const ADMIN_PW = "AdminSetup!2026x"; // 테스트 픽스처(임시 계정 전용, finally 삭제)

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { targetId: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  // 격리 org2/plant 정리(마지막 활성 ADMIN 테스트용)
  await prisma.plant.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: TAG } } });
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const dept = await prisma.department.findFirst({ where: { orgId: org.id }, select: { id: true } });
  await cleanup();

  let adminJar;
  try {
    // 셋업: 실제 ADMIN 픽스처 생성 → 실로그인(개발 우회 헤더 없이 권한 확보)
    await seedUser(prisma, { orgId: org.id, email: `${TAG}admin@test.local`, name: "셋업관리자", role: "ADMIN", password: ADMIN_PW });
    const a = await login(BASE, `${TAG}admin@test.local`, ADMIN_PW);
    ok(!!a.session?.user?.id, "셋업 ADMIN 실로그인 성공");
    adminJar = a.jar;
    const adminId = a.session.user.id;
    const AJ = (url, method, body) => jarJson(BASE, adminJar, url, method, body);

    // SSR 보호
    ok((await fetch(`${BASE}/login`)).status === 200, "SSR /login 200");
    ok((await fetch(`${BASE}/user`, { redirect: "manual" })).status === 307, "SSR /user 미로그인→/login 리다이렉트(307)");

    // ── #5 사용자 생성 + 임시비밀번호 1회 ──
    const email = `${TAG}editor@test.local`;
    const c = await AJ("/api/users", "POST", { name: "테스트에디터", email, role: "EDITOR", deptId: dept.id });
    ok(c.status === 201, `사용자 생성 201 (실제 ${c.status})`);
    const tempPassword = c.body?.data?.tempPassword;
    ok(typeof tempPassword === "string" && tempPassword.length >= 12, "임시비밀번호 응답 1회 포함(≥12자)");
    ok(/[A-Z]/.test(tempPassword) && /[a-z]/.test(tempPassword) && /[0-9]/.test(tempPassword) && /[!@#$%^&*?]/.test(tempPassword), "임시비밀번호 문자클래스 4종 포함");
    ok(c.body?.data?.user && !("password" in c.body.data.user) && c.body.data.user.mustChangePassword === true, "생성 응답: password 미포함·mustChangePassword=true");
    const userId = c.body?.data?.user?.id;

    const row = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, mustChangePassword: true, passwordChangedAt: true } });
    ok(/^\$2[aby]\$/.test(row.password) && row.password !== tempPassword, "DB: bcrypt 해시만 저장(평문·임시비번 아님)");
    ok(row.mustChangePassword === true && row.passwordChangedAt === null, "DB: mustChangePassword=true·passwordChangedAt=null");

    const createAudit = await prisma.auditLog.findFirst({ where: { targetId: userId, action: "CREATE" }, select: { diff: true } });
    const createDiffStr = JSON.stringify(createAudit?.diff ?? {});
    ok(!createDiffStr.includes(tempPassword) && !createDiffStr.includes(row.password), "AuditLog CREATE diff: 임시비번·해시 미저장");

    const dup = await AJ("/api/users", "POST", { name: "중복", email, role: "VIEWER" });
    ok(dup.status === 409, `이메일 중복 409 (실제 ${dup.status})`);

    const list = await AJ("/api/users", "GET");
    const listStr = JSON.stringify(list.body);
    ok(list.status === 200 && !listStr.includes(tempPassword) && !/"password"/.test(listStr), "GET /api/users: password·임시비번 미노출");

    // 전역 임시비번 누출 스캔
    const allAudit = await prisma.auditLog.findMany({ select: { diff: true } });
    const auditLeak = allAudit.some((x) => JSON.stringify(x.diff ?? "").includes(tempPassword));
    const allUsers = await prisma.user.findMany({ select: { name: true, email: true, password: true } });
    const userLeak = allUsers.some((u) => u.name.includes(tempPassword) || u.email.includes(tempPassword) || u.password === tempPassword);
    ok(!auditLeak && !userLeak, "임시비밀번호 DB 전역 무저장(감사·사용자 어디에도 없음)");

    // ── #4 실로그인 → 본인 비밀번호 변경 ──
    const { session: s1 } = await login(BASE, email, tempPassword);
    ok(s1?.user?.id === userId, "임시비번으로 실제 로그인 성공(세션 확립)");

    const { jar: userJar } = await login(BASE, email, tempPassword);
    const wrongPw = await jarJson(BASE, userJar, "/api/users/me/password", "PATCH", { currentPassword: "WrongPass123!", newPassword: "BrandNewPass!234" });
    ok(wrongPw.status === 400, `현재 비밀번호 불일치 400 (실제 ${wrongPw.status})`);

    const newPassword = "BrandNewPass!234";
    const chg = await jarJson(BASE, userJar, "/api/users/me/password", "PATCH", { currentPassword: tempPassword, newPassword });
    ok(chg.status === 200 && chg.body?.data?.mustChangePassword === false && !JSON.stringify(chg.body).includes(newPassword), "비밀번호 변경 200·mustChangePassword=false·응답에 평문 없음");

    const after = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, mustChangePassword: true, passwordChangedAt: true } });
    ok(after.mustChangePassword === false && after.passwordChangedAt !== null && after.password !== row.password, "DB: 변경 반영(해시 교체·mustChangePassword=false·passwordChangedAt 기록)");
    const chgAudit = await prisma.auditLog.findFirst({ where: { targetId: userId, action: "UPDATE" }, orderBy: { createdAt: "desc" }, select: { diff: true } });
    const chgDiffStr = JSON.stringify(chgAudit?.diff ?? {});
    ok(!chgDiffStr.includes(newPassword) && !chgDiffStr.includes(after.password) && !chgDiffStr.includes(tempPassword), "AuditLog UPDATE diff: 평문·해시 미저장");

    const reNew = await login(BASE, email, newPassword);
    ok(reNew.session?.user?.id === userId, "새 비밀번호로 재로그인 성공");
    const reOld = await login(BASE, email, tempPassword);
    ok(!reOld.session?.user?.id, "구 임시비밀번호로는 로그인 불가");

    // ── #6 마지막 활성 ADMIN 보호(격리 org2에서 검증 — 상주 실 ADMIN 영향 배제) ──
    void adminId;
    const org2 = await prisma.organization.create({ data: { name: `${TAG}org2` }, select: { id: true } });
    await seedUser(prisma, { orgId: org2.id, email: `${TAG}o2admin@test.local`, name: "격리관리자", role: "ADMIN", password: ADMIN_PW });
    const o2 = await login(BASE, `${TAG}o2admin@test.local`, ADMIN_PW);
    ok(!!o2.session?.user?.id, "격리 org2 ADMIN 실로그인");
    const o2Id = o2.session.user.id;
    const O2 = (url, method, body) => jarJson(BASE, o2.jar, url, method, body);

    const soleAdmins = await prisma.user.count({ where: { orgId: org2.id, role: "ADMIN", active: true } });
    ok(soleAdmins === 1, `org2 활성 ADMIN 1명(격리) 확인 (실제 ${soleAdmins})`);
    ok((await O2(`/api/users/${o2Id}`, "PATCH", { active: false })).status === 409, "마지막 활성 ADMIN 자기 비활성화 차단 409");
    ok((await O2(`/api/users/${o2Id}`, "PATCH", { role: "EDITOR" })).status === 409, "마지막 활성 ADMIN 자기 강등 차단 409");

    // org2에 2번째 ADMIN 추가 후엔 비활성화 허용
    const adminB = await seedUser(prisma, { orgId: org2.id, email: `${TAG}o2adminB@test.local`, name: "격리B", role: "ADMIN", password: ADMIN_PW });
    ok((await O2(`/api/users/${adminB}`, "PATCH", { active: false })).status === 200, "활성 ADMIN 2명 중 1명 비활성화 허용");

    // 역할가드 통과 변경 즉시 반영(부서 지정)
    const setDept = await AJ(`/api/users/${userId}`, "PATCH", { deptId: dept.id });
    ok(setDept.status === 200 && setDept.body.data.deptId === dept.id, "역할가드 통과 변경(부서 지정) 즉시 반영");

    console.log("\n  ※ 자기 역할 상승 차단: PATCH는 ADMIN 전용(비ADMIN 403 선차단)이라 API 재현 불가 → 단위테스트(user-guards)로 증명.");
  } finally {
    await cleanup();
  }

  console.log(`\nPhase 11b 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
