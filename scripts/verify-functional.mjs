/**
 * scripts/verify-functional.mjs — 업무 기능 통합 검증 (실로그인 기반, 삭제된 phase5b/6/10/10a 커버리지 승계)
 * 실행: NEXTAUTH_URL=http://localhost:3111 next dev -p 3111 기동 후 → node --env-file=.env scripts/verify-functional.mjs
 * 검증: 엑셀 Import(dryRun)·대시보드/추이/PAF/리포트 실측 수치 · codes/rates/plants/departments CRUD·409 ·
 *       rate 왕복 무오염 · 월마감 423/재오픈 · user PATCH 반영. 상주 v7 데이터는 read-only, 변경은 임시 픽스처(finally 삭제).
 * ⛔ 상주 실측 데이터 변경 금지(import는 dryRun). 임시 레코드(__vf__·ZZVF*)는 finally 전량 삭제. 개발 우회 미사용.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { login, jarJson, seedUser } from "./_authHelper.mjs";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const near = (a, b, eps = 1e-3) => typeof a === "number" && Math.abs(a - b) <= eps;
const TAG = "__vf__";
const PW = "FuncFixture!2026x";
const FIX = "data/20260709_MEGC_품질비용관리(Q-cost v7)_당진공장6월정리본 - v1.xlsx";

async function cleanup() {
  await prisma.costEntry.deleteMany({ where: { detail: { startsWith: TAG } } });
  await prisma.monthClose.deleteMany({ where: { yearMonth: "2027-10" } });
  await prisma.rateItem.deleteMany({ where: { code: { startsWith: "ZZVF" } } });
  await prisma.qcostCode.deleteMany({ where: { code: { startsWith: "ZZVF" } } });
  await prisma.department.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.plant.deleteMany({ where: { name: { startsWith: TAG } } });
  // 모든 __vf__ 사용자(관리자 + 생성 유저) 일괄 삭제
  const us = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  if (us.length) {
    const ids = us.map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { targetId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const orgId = org.id;
  const plant = await prisma.plant.findFirst({ where: { orgId }, select: { id: true, name: true } });
  const plantId = plant.id, plantName = plant.name;
  const usedEntry = await prisma.costEntry.findFirst({ where: { orgId }, select: { deptId: true, codeId: true, code: { select: { code: true } }, dept: { select: { name: true } } } });
  const usedCode = usedEntry.code.code, usedDeptName = usedEntry.dept.name, someDeptId = usedEntry.deptId, someCodeId = usedEntry.codeId;

  await cleanup();
  await seedUser(prisma, { orgId, email: `${TAG}admin@t.local`, name: "기능관리자", role: "ADMIN", password: PW });

  try {
    const a = await login(BASE, `${TAG}admin@t.local`, PW);
    ok(!!a.session?.user?.id, "기능검증 ADMIN 실로그인");
    const J = (url, method, body) => jarJson(BASE, a.jar, url, method, body);

    // ── 1) 엑셀 Import (dryRun, 무변경) — 파싱→행수·반려 ──
    const buf = readFileSync(FIX);
    const fd = new FormData();
    fd.append("file", new File([buf], "v7.xlsx"));
    fd.append("plantId", plantId);
    fd.append("dryRun", "1");
    const impRes = await fetch(`${BASE}/api/cost-entries/import`, { method: "POST", headers: { Cookie: a.jar.header() }, body: fd });
    const imp = await impRes.json();
    ok(impRes.status === 200 && imp.data?.dryRun === true && imp.data.inserted > 0 && imp.data.rejected.length === 0,
      `Import dryRun: 파싱 ${imp.data?.inserted}행·반려 ${imp.data?.rejected?.length} (무변경)`);

    // ── 2) 대시보드 실측 수치 (상주 데이터) ──
    const d = (await J(`/api/dashboard?plantId=${plantId}&yearMonth=2026-06`)).body.data;
    ok(near(d.cumulative.total, 26236.435), `대시보드 누적 26236.435 (실제 ${d.cumulative.total})`);
    ok(near(d.month.total, 9590), `대시보드 금월 9590 (실제 ${d.month.total})`);
    ok(near(d.kpi.failureRatio, 0.06048221350, 1e-8), `KPI 실패비율 0.0604822% (실제 ${d.kpi.failureRatio})`);
    ok(near(d.kpi.totalRatio, 0.13729165358, 1e-8), `KPI 총비율 0.1372917% (실제 ${d.kpi.totalRatio})`);
    ok(near(d.target.amounts.total, 191100), `목표 총액 191100 (실제 ${d.target.amounts.total})`);

    // ── 3) 추이·PAF·리포트 ──
    const tr = (await J(`/api/trend?plantId=${plantId}&year=2026`)).body.data;
    ok(near(tr.rows[5].total, 9590) && near(tr.rows[2].total, 3778.697), `추이 6월9590·3월3778.697`);
    const paf = (await J(`/api/analytics/paf?plantId=${plantId}&year=2026`)).body.data;
    ok(near(paf.summary.conformance, 14678.284) && near(paf.summary.failure, 11558.151), `PAF 적합14678.284·실패11558.151`);
    const rep = (await J(`/api/report/monthly?plantId=${plantId}&yearMonth=2026-06`)).body.data;
    ok(near(rep.dashboard.month.total, 9590) && rep.top.length > 0 && near(rep.top[0].total, 9400), `리포트 금월9590·Top1 9400`);

    // ── 4) codes CRUD + 409 ──
    ok((await J("/api/codes")).body.data.count >= 34, "codes GET ≥34");
    ok((await J("/api/codes", "POST", { category: "A", code: "ZZVF1", name: "기능테스트" })).status === 201, "codes POST 201");
    ok((await J("/api/codes", "POST", { category: "A", code: "ZZVF1", name: "중복" })).status === 409, "codes 중복 409");
    const zz = await prisma.qcostCode.findFirst({ where: { orgId, code: "ZZVF1" }, select: { id: true } });
    ok((await J(`/api/codes/${zz.id}`, "PATCH", { name: "수정됨" })).status === 200, "codes PATCH 200");
    ok((await J(`/api/codes/${zz.id}`, "DELETE")).status === 200, "codes DELETE(미사용) 200");
    const usedCodeRow = await prisma.qcostCode.findFirst({ where: { orgId, code: usedCode }, select: { id: true } });
    ok((await J(`/api/codes/${usedCodeRow.id}`, "DELETE")).status === 409, `사용 중 코드 삭제 409 (${usedCode})`);

    // ── 5) rates: 기밀 조회·값·lookup·PUT 왕복 무오염 ──
    const rget = (await J(`/api/rates?plantId=${plantId}`)).body.data;
    ok(rget.confidential === true, "rates GET confidential=true");
    const s6 = rget.items?.find((r) => r.code === "S6");
    ok(near(Number(s6?.value), 23), `S6 임률=23 (실제 ${s6?.value})`);
    ok(near(Number((await J("/api/rates/lookup?kind=tech")).body.data?.value), 23), "lookup tech(S6)=23");
    ok((await J("/api/rates", "PUT", { plantId, items: [{ group: "S", code: "ZZVF9", name: "기능임률", value: 99, unit: "천원/Hr" }] })).status === 200, "rates PUT 임시코드 200");
    const after = (await J(`/api/rates?plantId=${plantId}`)).body.data.items;
    ok(after.find((r) => r.code === "ZZVF9")?.value == 99 && after.find((r) => r.code === "S6")?.value == 23, "rate 왕복: 신규 반영·기존 S6 무오염");

    // ── 6) plants CRUD + 409 ──
    const pc = (await J("/api/plants", "POST", { name: `${TAG}공장` })).body.data;
    ok(pc?.id, "plants POST 201");
    ok((await J(`/api/plants/${pc.id}`, "PATCH", { name: `${TAG}공장2` })).status === 200, "plants PATCH 200");
    ok((await J("/api/plants", "POST", { name: plantName })).status === 409, `plants 중복명 409 (${plantName})`);
    ok((await J(`/api/plants/${plantId}`, "DELETE")).status === 409, `plants 하위데이터 삭제 409 (${plantName})`);
    ok((await J(`/api/plants/${pc.id}`, "DELETE")).status === 200, "plants 빈 공장 DELETE 200");

    // ── 7) departments CRUD + 409 ──
    const dc = (await J("/api/departments", "POST", { name: `${TAG}부서`, sortNo: 99 })).body.data;
    ok(dc?.id, "departments POST 201");
    ok((await J(`/api/departments/${dc.id}`, "PATCH", { name: `${TAG}부서2`, sortNo: 98 })).status === 200, "departments PATCH 200");
    ok((await J("/api/departments", "POST", { name: usedDeptName })).status === 409, `departments 중복명 409 (${usedDeptName})`);
    ok((await J(`/api/departments/${someDeptId}`, "DELETE")).status === 409, `departments 참조 삭제 409 (${usedDeptName})`);
    ok((await J(`/api/departments/${dc.id}`, "DELETE")).status === 200, "departments 빈 부서 DELETE 200");

    // ── 8) 월마감 423 / 재오픈 ──
    const YM = "2027-10", OCC = "2027-10-01";
    const e1 = await J("/api/cost-entries", "POST", { plantId, deptId: someDeptId, codeId: someCodeId, occurredOn: OCC, detail: `${TAG}e1`, materialCost: 1 });
    ok(e1.status === 201, "마감전 cost POST 201");
    ok((await J("/api/close", "POST", { plantId, yearMonth: YM })).status === 201, "월마감 POST 201");
    ok((await J("/api/cost-entries", "POST", { plantId, deptId: someDeptId, codeId: someCodeId, occurredOn: OCC, detail: `${TAG}e2`, materialCost: 1 })).status === 423, "마감월 cost POST 423");
    ok((await J("/api/sales", "PUT", { plantId, year: 2027, months: [{ month: 10, amount: 1 }] })).status === 423, "마감월 sales PUT 423");
    ok((await J(`/api/close/${YM}?plantId=${plantId}`, "DELETE", {})).status === 400, "재오픈 사유 없음 400");
    ok((await J(`/api/close/${YM}?plantId=${plantId}`, "DELETE", { reason: "기능검증" })).status === 200, "재오픈(사유) 200");
    ok((await J("/api/cost-entries", "POST", { plantId, deptId: someDeptId, codeId: someCodeId, occurredOn: OCC, detail: `${TAG}e3`, materialCost: 1 })).status === 201, "재오픈 후 cost POST 201");

    // ── 9) user PATCH 역할·활성 반영 ──
    const nu = (await J("/api/users", "POST", { name: "기능유저", email: `${TAG}u1@t.local`, role: "VIEWER" })).body.data.user;
    const up = await J(`/api/users/${nu.id}`, "PATCH", { role: "EDITOR", active: false });
    ok(up.status === 200 && up.body.data.role === "EDITOR" && up.body.data.active === false, "user PATCH 역할·활성 반영");
  } finally {
    await cleanup();
  }

  console.log(`\n업무 기능 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
