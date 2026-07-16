/**
 * scripts/verify-phase11c.mjs — Phase 11c(전면 권한 강제·우회 제거) 통합 검증 (실로그인 기반)
 * 실행: NEXTAUTH_URL=http://localhost:3111 next dev -p 3111 기동 후 → node --env-file=.env scripts/verify-phase11c.mjs
 * 검증: 4역할×대표API 허용/차단 매트릭스 · 타부서 EDITOR 403 · 타테넌트 id 404 · 미인증 401 ·
 *       debug 헤더 무시(무세션 401) · mustChangePassword 403(PASSWORD_CHANGE_REQUIRED)·me/password 예외
 * ⛔ 스키마·기존데이터 불변. 테스트 계정·2번째 org·테스트 원장(__phase11c__*)은 finally 전량 삭제. 우회 헤더 미사용.
 */
import { PrismaClient } from "@prisma/client";
import { login, jarJson, seedUser, Jar } from "./_authHelper.mjs";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const TAG = "__phase11c__";
const PW = "RoleFixture!2026x"; // 테스트 픽스처(임시 계정 전용, finally 삭제)

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) await prisma.auditLog.deleteMany({ where: { targetId: { in: ids } } });
  await prisma.costEntry.deleteMany({ where: { detail: { startsWith: TAG } } });
  if (ids.length) await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.plant.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.organization.deleteMany({ where: { name: { startsWith: TAG } } });
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const orgId = org.id;
  const plant = await prisma.plant.findFirst({ where: { orgId }, select: { id: true } });
  const plantId = plant.id;
  const depts = await prisma.department.findMany({ where: { orgId }, take: 2, orderBy: { sortNo: "asc" }, select: { id: true } });
  const deptA = depts[0].id, deptB = depts[1].id;
  const code = await prisma.qcostCode.findFirst({ where: { orgId }, select: { id: true } });
  const YM = "2027-12"; const OCC = "2027-12-01"; // 실데이터 없는 미래월(정리 안전)

  await cleanup();

  try {
    // ── 역할 픽스처 + 2번째 org(타테넌트) 생성 ──
    await seedUser(prisma, { orgId, email: `${TAG}admin@t.local`, name: "관리자", role: "ADMIN", password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}mgr@t.local`, name: "매니저", role: "MANAGER", password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}eda@t.local`, name: "에디터A", role: "EDITOR", deptId: deptA, password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}edb@t.local`, name: "에디터B", role: "EDITOR", deptId: deptB, password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}viewer@t.local`, name: "뷰어", role: "VIEWER", password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}chg@t.local`, name: "변경필요", role: "EDITOR", deptId: deptA, mustChange: true, password: PW });
    const org2 = await prisma.organization.create({ data: { name: `${TAG}org2` }, select: { id: true } });
    const plant2 = await prisma.plant.create({ data: { orgId: org2.id, name: `${TAG}plant2` }, select: { id: true } });

    // ── 실로그인 ──
    const J = {};
    for (const [k, e] of [["admin", "admin"], ["mgr", "mgr"], ["edA", "eda"], ["edB", "edb"], ["viewer", "viewer"], ["chg", "chg"]]) {
      const r = await login(BASE, `${TAG}${e}@t.local`, PW);
      J[k] = r.jar;
      ok(!!r.session?.user?.id, `실로그인 성공: ${k}`);
    }
    const req = (role, url, method = "GET", body) => jarJson(BASE, J[role], url, method, body);

    // ── 역할 매트릭스: GET /api/dashboard (VIEWER+) ──
    const DASH = `/api/dashboard?plantId=${plantId}&yearMonth=2026-06`;
    for (const role of ["viewer", "edA", "mgr", "admin"]) ok((await req(role, DASH)).status === 200, `dashboard 200: ${role}`);

    // GET /api/rates (MANAGER+ 기밀)
    const RATES = `/api/rates?plantId=${plantId}`;
    ok((await req("viewer", RATES)).status === 403, "rates 403: VIEWER");
    ok((await req("edA", RATES)).status === 403, "rates 403: EDITOR");
    ok((await req("mgr", RATES)).status === 200, "rates 200: MANAGER");
    ok((await req("admin", RATES)).status === 200, "rates 200: ADMIN");

    // PUT /api/rates (ADMIN) — mgr 403(role), admin은 role 통과 후 400(무효 바디, 미변경)
    ok((await req("mgr", "/api/rates", "PUT", {})).status === 403, "rates PUT 403: MANAGER");
    ok((await req("admin", "/api/rates", "PUT", {})).status === 400, "rates PUT: ADMIN 역할통과(무효바디 400·미변경)");

    // GET /api/users (ADMIN)
    ok((await req("viewer", "/api/users")).status === 403, "users 403: VIEWER");
    ok((await req("mgr", "/api/users")).status === 403, "users 403: MANAGER");
    ok((await req("admin", "/api/users")).status === 200, "users 200: ADMIN");

    // GET /api/rates/lookup (EDITOR, 값만)
    ok((await req("viewer", "/api/rates/lookup?kind=tech")).status === 403, "rates/lookup 403: VIEWER");
    ok((await req("edA", "/api/rates/lookup?kind=tech")).status === 200, "rates/lookup 200: EDITOR");

    // GET /api/report/monthly (MANAGER)
    const REP = `/api/report/monthly?plantId=${plantId}&yearMonth=2026-06`;
    ok((await req("edA", REP)).status === 403, "report 403: EDITOR");
    ok((await req("mgr", REP)).status === 200, "report 200: MANAGER");

    // POST /api/close (MANAGER) — viewer/edA 403, mgr는 role 통과(무효바디 400·미생성)
    ok((await req("viewer", "/api/close", "POST", {})).status === 403, "close POST 403: VIEWER");
    ok((await req("edA", "/api/close", "POST", {})).status === 403, "close POST 403: EDITOR");
    ok((await req("mgr", "/api/close", "POST", {})).status === 400, "close POST: MANAGER 역할통과(무효바디 400·미생성)");

    // ── 부서 범위: EDITOR 쓰기 ──
    const entry = { plantId, deptId: deptA, codeId: code.id, occurredOn: OCC, detail: `${TAG}entry`, materialCost: 1 };
    ok((await req("viewer", "/api/cost-entries", "POST", entry)).status === 403, "cost POST 403: VIEWER");
    const edAcreate = await req("edA", "/api/cost-entries", "POST", entry);
    ok(edAcreate.status === 201, `cost POST 201: EDITOR 자기부서 (실제 ${edAcreate.status})`);
    ok((await req("edB", "/api/cost-entries", "POST", entry)).status === 403, "cost POST 403: EDITOR 타부서(deptA)");

    // ── 타테넌트 id → 404 ──
    ok((await req("admin", "/api/close", "POST", { plantId: plant2.id, yearMonth: YM })).status === 404, "타테넌트 plantId → 404(close)");
    ok((await req("admin", "/api/cost-entries", "POST", { ...entry, plantId: plant2.id })).status === 404, "타테넌트 plantId → 404(cost)");

    // ── 미인증 401 (쿠키 없는 빈 Jar) ──
    ok((await jarJson(BASE, new Jar(), DASH)).status === 401, "미인증 → 401 (dashboard)");
    ok((await jarJson(BASE, new Jar(), "/api/users")).status === 401, "미인증 → 401 (users)");

    // ── debug 헤더 무시(무세션 401) ──
    const dbg = await fetch(BASE + DASH, { headers: { "x-qcost-debug-role": "ADMIN" } });
    ok(dbg.status === 401, "x-qcost-debug-role 무시 → 401(우회 제거 증명)");

    // ── mustChangePassword 게이팅 ──
    const gated = await req("chg", DASH);
    ok(gated.status === 403 && gated.body?.error?.code === "PASSWORD_CHANGE_REQUIRED", `최초변경 사용자 보호API 403 PASSWORD_CHANGE_REQUIRED (실제 ${gated.status}/${gated.body?.error?.code})`);
    const chgPw = await req("chg", "/api/users/me/password", "PATCH", { currentPassword: PW, newPassword: "AfterChange!2026x" });
    ok(chgPw.status === 200, `최초변경 사용자 me/password 예외 허용 200 (실제 ${chgPw.status})`);
    const afterChg = await login(BASE, `${TAG}chg@t.local`, "AfterChange!2026x");
    ok((await jarJson(BASE, afterChg.jar, DASH)).status === 200, "변경 후 보호API 200(게이트 해제)");

    console.log("\n  ※ 자기 역할 상승: PATCH ADMIN 전용(비ADMIN 403 선차단) → 단위테스트(user-guards)로 증명.");
  } finally {
    await cleanup();
  }

  console.log(`\nPhase 11c 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
