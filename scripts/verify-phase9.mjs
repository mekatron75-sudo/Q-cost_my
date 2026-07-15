/**
 * scripts/verify-phase9.mjs — Phase 9 분석군 화면 API·Export 실측(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase9.mjs
 * 검증: trend·dept·paf·report GET 연동 + 각 Export xlsx 다운로드(시트·값).
 */
import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;
const J = async (r) => (await r.json()).data;
async function sheet(url, name) {
  const r = await fetch(url);
  const wb = XLSX.read(new Uint8Array(await r.arrayBuffer()), { type: "array" });
  return { status: r.status, names: wb.SheetNames, rows: XLSX.utils.sheet_to_json(wb.Sheets[name ?? wb.SheetNames[0]]) };
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;
  const P = `plantId=${plantId}`;

  for (const [name, path] of [["trend", "/trend"], ["dept", "/dept"], ["paf", "/paf"], ["report", "/report"]]) {
    ok((await fetch(`${BASE}${path}`)).status === 200, `SSR ${path} 200`);
  }

  // trend
  const tr = await J(await fetch(`${BASE}/api/trend?${P}&year=2026`));
  ok(near(tr.rows[5].total, 9590), `trend 6월 9590 (실제 ${tr.rows[5].total})`);
  const trx = await sheet(`${BASE}/api/trend/export?${P}&year=2026`, "월별추이");
  ok(trx.status === 200 && near(Number(trx.rows[5]["합계"]), 9590), `trend export 6월=9590`);

  // dept
  const dp = await J(await fetch(`${BASE}/api/analytics/dept?${P}&yearMonth=2026-06&mode=cum`));
  ok(dp.rows.length === 6 && near(dp.rows.find((r) => r.dept === "품질").P, 10283.179), `dept cum 품질 P10283.179`);
  const dpx = await sheet(`${BASE}/api/analytics/dept/export?${P}&yearMonth=2026-06&mode=cum`, "부서별");
  ok(dpx.status === 200 && dpx.rows.length >= 6, `dept export 부서별 ${dpx.rows.length}행`);

  // paf
  const paf = await J(await fetch(`${BASE}/api/analytics/paf?${P}&year=2026`));
  ok(near(paf.summary.conformance, 14678.284) && near(paf.summary.failure, 11558.151), `paf 적합14678.284·실패11558.151`);
  const pafx = await sheet(`${BASE}/api/analytics/paf/export?${P}&year=2026`, "PAF구조");
  ok(pafx.status === 200 && pafx.rows.some((r) => r["월"] === "합계"), `paf export 합계행 포함`);

  // report
  const rep = await J(await fetch(`${BASE}/api/report/monthly?${P}&yearMonth=2026-06`));
  ok(near(rep.dashboard.month.total, 9590) && near(rep.top[0].total, 9400), `report 금월9590·Top1 9400`);
  const repx = await sheet(`${BASE}/api/report/monthly/export?${P}&yearMonth=2026-06`);
  ok(repx.status === 200 && repx.names.length === 3, `report export 3시트 (${repx.names.join(",")})`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
