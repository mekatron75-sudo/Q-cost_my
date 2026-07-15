/**
 * scripts/verify-phase4b.mjs — Phase 4b Import/Export 실측 왕복 검증(개발 DB 대상)
 * 실행: 1) dev 서버(PORT=3111)  2) node --env-file=.env scripts/verify-phase4b.mjs
 * 검증: 픽스처 Import→GET 누적 26,236.435·금월 9,590→재Import 멱등(합계·건수 불변)→Export 재파싱 합계.
 * 주의: 실제 픽스처 데이터가 dev DB에 남음(이후 대시보드 단계에서 활용). 멱등이라 재실행 안전.
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;

async function importFixture(plantId, buf) {
  const fd = new FormData();
  fd.append("plantId", plantId);
  fd.append("file", new Blob([buf]), "fixture.xlsx");
  const res = await fetch(`${BASE}/api/cost-entries/import`, { method: "POST", body: fd });
  return { status: res.status, body: await res.json() };
}
async function getEntries(plantId, qs = "") {
  const res = await fetch(`${BASE}/api/cost-entries?plantId=${plantId}${qs}`);
  return (await res.json()).data;
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;

  const dataDir = path.resolve("data");
  const fx = fs.readdirSync(dataDir).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"));
  if (!fx) { console.error("픽스처 없음"); process.exit(1); }
  const buf = fs.readFileSync(path.join(dataDir, fx));
  console.log("픽스처:", fx);

  // 1) Import
  const imp = await importFixture(plantId, buf);
  ok(imp.status === 200, `Import 200 (실제 ${imp.status})`);
  ok(imp.body?.data?.inserted > 0, `inserted=${imp.body?.data?.inserted} (>0)`);
  ok((imp.body?.data?.rejected ?? []).length === 0, `rejected 0건 (실제 ${(imp.body?.data?.rejected ?? []).length})`);
  console.log("   replacedMonths:", imp.body?.data?.replacedMonths, "warnings:", (imp.body?.data?.warnings ?? []).length);
  const firstInserted = imp.body?.data?.inserted;

  // 2) GET 전체 누적 = 26,236.435 (분류별)
  const all = await getEntries(plantId);
  ok(near(all.summary.total, 26236.435), `누적 total = 26,236.435 (실제 ${all.summary.total})`);
  ok(near(all.summary.A, 3187.105), `A = 3187.105 (실제 ${all.summary.A})`);
  ok(near(all.summary.P, 11491.179), `P = 11491.179 (실제 ${all.summary.P})`);
  ok(near(all.summary.IF, 2219.551), `IF = 2219.551 (실제 ${all.summary.IF})`);
  ok(near(all.summary.EF, 9338.6), `EF = 9338.6 (실제 ${all.summary.EF})`);

  // 3) 금월(2026-06) = 9,590 (P9400 + EF190)
  const jun = await getEntries(plantId, "&yearMonth=2026-06");
  ok(near(jun.summary.total, 9590), `2026-06 금월 = 9,590 (실제 ${jun.summary.total})`);
  ok(near(jun.summary.P, 9400) && near(jun.summary.EF, 190), `2026-06 P9400·EF190 (실제 P${jun.summary.P}·EF${jun.summary.EF})`);

  // 4) 재Import 멱등 — 건수·합계 불변(교체이므로 2배 안 됨)
  const imp2 = await importFixture(plantId, buf);
  const all2 = await getEntries(plantId);
  ok(imp2.body?.data?.inserted === firstInserted, `재Import inserted 동일 (${imp2.body?.data?.inserted} = ${firstInserted})`);
  ok(all2.count === all.count, `재Import 후 건수 불변 (${all2.count} = ${all.count})`);
  ok(near(all2.summary.total, 26236.435), `재Import 후 누적 여전히 26,236.435 (실제 ${all2.summary.total})`);

  // 5) Export 왕복 — xlsx 재파싱 합계열
  const exp = await fetch(`${BASE}/api/cost-entries/export?plantId=${plantId}`);
  ok(exp.status === 200, `Export 200 (실제 ${exp.status})`);
  const bytes = new Uint8Array(await exp.arrayBuffer());
  const wb = XLSX.read(bytes, { type: "array" });
  const json = XLSX.utils.sheet_to_json(wb.Sheets["품질비용"]);
  const total = json.reduce((a, r) => a + Number(r["합계(천원)"]), 0);
  ok(near(total, 26236.435), `Export 재파싱 합계 = 26,236.435 (실제 ${total}, ${json.length}행)`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
