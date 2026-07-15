/**
 * scripts/verify-phase6.mjs — Phase 6 dashboard·trend·analytics·report 실측 검증(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase6.mjs
 * 검증: dashboard가 엑셀 DASHBOARD와 소수점 일치 + trend/dept/paf/report(+export·MANAGER 403).
 * 전제: Phase 4b/5 데이터 상주(원장 49건·매출·목표·코드명).
 */
import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const near = (a, b, t = 0.001) => Math.abs(a - b) <= t;
const J = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const asRole = (role) => ({ "x-qcost-debug-role": role });

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;
  const P = `plantId=${plantId}`;

  // ── dashboard: DASHBOARD 1:1 ──
  const d = (await J(await fetch(`${BASE}/api/dashboard?${P}&yearMonth=2026-06`))).body?.data;
  ok(near(d.month.total, 9590), `금월 총 9590 (실제 ${d?.month.total})`);
  ok(near(d.month.ratio.P, 98.01876955, 1e-5), `금월 P비율 98.0188% (실제 ${d?.month.ratio.P})`);
  ok(near(d.cumulative.total, 26236.435), `누적 26236.435 (실제 ${d?.cumulative.total})`);
  ok(near(d.cumulative.A, 3187.105) && near(d.cumulative.EF, 9338.6), `누적 A3187.105·EF9338.6`);
  ok(near(d.cumulative.ratio.A, 12.14762981, 1e-5), `누적 A비율 12.1476% (실제 ${d?.cumulative.ratio.A})`);
  ok(near(d.target.amounts.total, 191100), `목표 총액 191100 (실제 ${d?.target.amounts.total})`);
  const q = d.byDept.find((x) => x.dept === "품질"), l = d.byDept.find((x) => x.dept === "물류");
  ok(near(q?.P, 9400) && near(l?.EF, 190) && d.byDept.length === 6, `부서별 품질P9400·물류EF190(6행)`);
  ok(near(d.kpi.failureRatio, 0.06048221350, 1e-8), `KPI 실패비율 0.0604822% (실제 ${d?.kpi.failureRatio})`);
  ok(near(d.kpi.totalRatio, 0.13729165358, 1e-8), `KPI 총비율 0.1372917% (실제 ${d?.kpi.totalRatio})`);
  ok(d.kpi.achievement === 100, `KPI 달성률 100 (실제 ${d?.kpi.achievement})`);
  ok(near(d.trend[0].total, 5831.205) && near(d.trend[5].total, 9590), `추이 1월5831.205·6월9590`);

  // ── trend ──
  const tr = (await J(await fetch(`${BASE}/api/trend?${P}&year=2026`))).body?.data;
  ok(near(tr.rows[2].total, 3778.697), `trend 3월 3778.697 (실제 ${tr?.rows[2].total})`);

  // ── analytics/dept ──
  const dm = (await J(await fetch(`${BASE}/api/analytics/dept?${P}&yearMonth=2026-06&mode=month`))).body?.data;
  ok(near(dm.rows.find((x) => x.dept === "품질")?.P, 9400), `dept month 품질 P9400`);
  const dc = (await J(await fetch(`${BASE}/api/analytics/dept?${P}&yearMonth=2026-06&mode=cum`))).body?.data;
  ok(dc.rows.reduce((a, x) => a + x.total, 0) > 9590, `dept cum 총합 > 금월(누적)`);

  // ── analytics/paf ──
  const paf = (await J(await fetch(`${BASE}/api/analytics/paf?${P}&year=2026`))).body?.data;
  ok(near(paf.summary.conformance, 14678.284) && near(paf.summary.failure, 11558.151), `PAF 적합14678.284·실패11558.151`);

  // ── report/monthly (MANAGER) ──
  const rep = (await J(await fetch(`${BASE}/api/report/monthly?${P}&yearMonth=2026-06`))).body?.data;
  ok(near(rep.dashboard.month.total, 9590), `report 대시보드 금월 9590`);
  ok(rep.top.length > 0 && near(rep.top[0].total, 9400), `report Top1 = 9400 (실제 ${rep?.top[0]?.total})`);
  ok(rep.momCompare.prevYearMonth === "2026-05" && near(rep.momCompare.prevTotal, 1365), `전월대비 5월 1365`);

  // ── report VIEWER → 403 ──
  const rv = await J(await fetch(`${BASE}/api/report/monthly?${P}&yearMonth=2026-06`, { headers: asRole("VIEWER") }));
  ok(rv.status === 403, `report VIEWER 403 (실제 ${rv.status})`);

  // ── report export 3시트 ──
  const exp = await fetch(`${BASE}/api/report/monthly/export?${P}&yearMonth=2026-06`);
  const wb = XLSX.read(new Uint8Array(await exp.arrayBuffer()), { type: "array" });
  ok(exp.status === 200 && wb.SheetNames.length === 3, `export 3시트 (실제 ${wb.SheetNames.join(",")})`);
  const trendRows = XLSX.utils.sheet_to_json(wb.Sheets["월별추이"]);
  ok(near(Number(trendRows[5]?.["합계"]), 9590), `export 월별추이 6월=9590 (실제 ${trendRows[5]?.["합계"]})`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
