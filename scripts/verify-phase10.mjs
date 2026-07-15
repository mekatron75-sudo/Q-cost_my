/**
 * scripts/verify-phase10.mjs — Phase 10b(close·org·user API·화면) 실측(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase10.mjs
 * 검증: SSR · 월마감 423/재오픈 왕복 · plant/dept CRUD·409 · user 목록·PATCH · 권한별 200/201/403/409/423 · departments GET 회귀
 * ⛔ 스키마·기존데이터 불변. 테스트 데이터(임시 공장·부서·사용자·미래월 비용·마감)는 종료 시 전량 정리(finally).
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const hdr = (role) => (role ? { "x-qcost-debug-role": role } : {});
async function jget(url, role) { const r = await fetch(BASE + url, { headers: hdr(role) }); return { status: r.status, body: await r.json() }; }
async function jsend(url, method, body, role) {
  const r = await fetch(BASE + url, { method, headers: { "Content-Type": "application/json", ...hdr(role) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true, name: true } } } });
  const orgId = org.id, plantId = org.plants[0].id, plantName = org.plants[0].name;
  const usedEntry = await prisma.costEntry.findFirst({ where: { orgId }, select: { deptId: true, codeId: true, dept: { select: { name: true } } } });
  const deptId = usedEntry.deptId, codeId = usedEntry.codeId, usedDeptName = usedEntry.dept.name;
  const TESTYM = "2027-11"; // 실데이터 없는 미래월(정리 안전)

  const created = { plantId: null, deptId: null, userId: null, entryId: null, closed: false };
  try {
    // 1. SSR
    ok((await fetch(`${BASE}/close`)).status === 200, "SSR /close 200");
    ok((await fetch(`${BASE}/org`)).status === 200, "SSR /org 200");
    ok((await fetch(`${BASE}/user`)).status === 200, "SSR /user 200");

    // 2. departments GET 회귀(형식·건수 불변)
    const dg = await jget("/api/departments", "VIEWER");
    const depList = dg.body.data?.departments;
    ok(dg.status === 200 && Array.isArray(depList) && depList.length >= 6 && "id" in depList[0] && "name" in depList[0] && "sortNo" in depList[0], `departments GET 회귀없음 (${depList?.length}건, {id,name,sortNo})`);

    // ── A. 월마감 423/재오픈 ──────────────────────────
    // VIEWER/EDITOR close 조회 403
    ok((await jget(`/api/close?plantId=${plantId}&year=2027`, "VIEWER")).status === 403, "VIEWER GET /api/close 403");
    ok((await jget(`/api/close?plantId=${plantId}&year=2027`, "EDITOR")).status === 403, "EDITOR GET /api/close 403");
    const cg = await jget(`/api/close?plantId=${plantId}&year=2027`, "MANAGER");
    ok(cg.status === 200 && cg.body.data.rows.length === 12, `MANAGER GET /api/close 12행`);

    // 마감(MANAGER)
    const cpost = await jsend("/api/close", "POST", { plantId, yearMonth: TESTYM }, "MANAGER");
    ok(cpost.status === 201 && cpost.body.data.closed === true, `MANAGER POST /api/close 201 (${TESTYM} 마감)`);
    created.closed = cpost.status === 201;
    // 중복 마감 409
    ok((await jsend("/api/close", "POST", { plantId, yearMonth: TESTYM }, "MANAGER")).status === 409, "중복 마감 409");

    // 마감월 cost POST 423
    const costBody = { plantId, deptId, codeId, occurredOn: `${TESTYM}-15`, detail: "10b 마감검증", materialCost: 1 };
    const c423 = await jsend("/api/cost-entries", "POST", costBody);
    ok(c423.status === 423, `마감월 cost POST 423 (실제 ${c423.status})`);
    // 마감월 sales PUT 423
    const s423 = await jsend("/api/sales", "PUT", { plantId, year: 2027, months: [{ month: 11, amount: 100 }] });
    ok(s423.status === 423, `마감월 sales PUT 423 (실제 ${s423.status})`);

    // MANAGER 재오픈 403 / 사유누락 400 / ADMIN+사유 200
    ok((await jsend(`/api/close/${TESTYM}?plantId=${plantId}`, "DELETE", { reason: "x" }, "MANAGER")).status === 403, "MANAGER 재오픈 403");
    ok((await jsend(`/api/close/${TESTYM}?plantId=${plantId}`, "DELETE", {})).status === 400, "사유 없는 재오픈 400");
    const reopen = await jsend(`/api/close/${TESTYM}?plantId=${plantId}`, "DELETE", { reason: "검증용 재오픈" });
    ok(reopen.status === 200 && reopen.body.data.reopened === 1, "ADMIN 재오픈(사유) 200");
    created.closed = false;

    // 재오픈 후 동일 입력 정상 저장(201)
    const cOpen = await jsend("/api/cost-entries", "POST", costBody);
    ok(cOpen.status === 201, `재오픈 후 cost POST 201 (실제 ${cOpen.status})`);
    created.entryId = cOpen.body.data?.id ?? null;

    // ── B. 공장 CRUD·409 ─────────────────────────────
    ok((await jget("/api/plants", "VIEWER")).status === 200, "VIEWER GET /api/plants 200");
    ok((await jsend("/api/plants", "POST", { name: "ZZ신규공장" }, "VIEWER")).status === 403, "VIEWER POST /api/plants 403");
    const pc = await jsend("/api/plants", "POST", { name: "ZZ신규공장" });
    ok(pc.status === 201, "ADMIN POST /api/plants 201");
    created.plantId = pc.body.data?.id ?? null;
    ok((await jsend(`/api/plants/${created.plantId}`, "PATCH", { name: "ZZ수정공장" })).status === 200, "ADMIN PATCH plant 200");
    ok((await jsend("/api/plants", "POST", { name: plantName })).status === 409, `중복 공장명 409 (${plantName})`);
    ok((await jsend(`/api/plants/${plantId}`, "DELETE")).status === 409, `하위데이터 공장 삭제 409 (${plantName})`);
    ok((await jsend(`/api/plants/${created.plantId}`, "DELETE")).status === 200, "ADMIN DELETE 빈 공장 200");
    created.plantId = null;

    // ── C. 부서 CRUD·409 ─────────────────────────────
    ok((await jsend("/api/departments", "POST", { name: "ZZ신규부서", sortNo: 99 }, "VIEWER")).status === 403, "VIEWER POST /api/departments 403");
    const dc = await jsend("/api/departments", "POST", { name: "ZZ신규부서", sortNo: 99 });
    ok(dc.status === 201, "ADMIN POST /api/departments 201");
    created.deptId = dc.body.data?.id ?? null;
    ok((await jsend(`/api/departments/${created.deptId}`, "PATCH", { name: "ZZ수정부서", sortNo: 98 })).status === 200, "ADMIN PATCH dept 200");
    ok((await jsend("/api/departments", "POST", { name: usedDeptName })).status === 409, `중복 부서명 409 (${usedDeptName})`);
    ok((await jsend(`/api/departments/${deptId}`, "DELETE")).status === 409, `참조있는 부서 삭제 409 (${usedDeptName})`);
    ok((await jsend(`/api/departments/${created.deptId}`, "DELETE")).status === 200, "ADMIN DELETE 빈 부서 200");
    created.deptId = null;

    // ── D. 사용자 목록·PATCH ──────────────────────────
    const tu = await prisma.user.create({ data: { orgId, email: "zztest@example.com", name: "ZZ검증유저", password: "x", role: "VIEWER", active: true } });
    created.userId = tu.id;
    ok((await jget("/api/users", "MANAGER")).status === 403, "MANAGER GET /api/users 403");
    const ug = await jget("/api/users");
    const listed = ug.body.data?.users?.find((u) => u.id === tu.id);
    ok(ug.status === 200 && listed && !("password" in listed), "ADMIN GET /api/users 200·password 미노출");
    const upatch = await jsend(`/api/users/${tu.id}`, "PATCH", { role: "EDITOR", deptId, active: false });
    ok(upatch.status === 200 && upatch.body.data.role === "EDITOR" && upatch.body.data.deptId === deptId && upatch.body.data.active === false, "ADMIN PATCH user 역할·부서·활성 반영");
    ok((await jsend(`/api/users/${tu.id}`, "PATCH", { role: "VIEWER" }, "MANAGER")).status === 403, "MANAGER PATCH user 403");

    console.log(`\n결과: ${pass} pass / ${fail} fail`);
  } finally {
    // ── 정리: 생성한 테스트 데이터 전량 삭제 ──
    if (created.entryId) await prisma.costEntry.deleteMany({ where: { id: created.entryId } });
    if (created.userId) await prisma.user.deleteMany({ where: { id: created.userId } });
    if (created.deptId) await prisma.department.deleteMany({ where: { id: created.deptId } });
    if (created.plantId) await prisma.plant.deleteMany({ where: { id: created.plantId } });
    if (created.closed) await prisma.monthClose.deleteMany({ where: { orgId, plantId, yearMonth: TESTYM } });
    // 방어적 정리(이름/미래월 기준 잔여물)
    await prisma.costEntry.deleteMany({ where: { orgId, plantId, yearMonth: TESTYM } });
    await prisma.monthClose.deleteMany({ where: { orgId, plantId, yearMonth: TESTYM } });
    await prisma.user.deleteMany({ where: { orgId, email: "zztest@example.com" } });
    await prisma.department.deleteMany({ where: { orgId, name: { in: ["ZZ신규부서", "ZZ수정부서"] } } });
    await prisma.plant.deleteMany({ where: { orgId, name: { in: ["ZZ신규공장", "ZZ수정공장"] } } });
  }
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
