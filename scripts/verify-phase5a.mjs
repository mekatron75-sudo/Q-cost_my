/**
 * scripts/verify-phase5a.mjs — Phase 5a sales·targets 실측 검증(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase5a.mjs
 * 검증: 매출 Import→GET 누적 8,210,600·재Import 멱등·PUT·Export 왕복 / 목표 GET(환산금액·비율합)·PUT 경고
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
const J = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;
  const dir = path.resolve("data");
  const fx = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"));
  const buf = fs.readFileSync(path.join(dir, fx));

  // ── 매출 Import ──
  const fd = new FormData();
  fd.append("plantId", plantId); fd.append("year", "2026");
  fd.append("file", new Blob([buf]), "fx.xlsx");
  const imp = await J(await fetch(`${BASE}/api/sales/import`, { method: "POST", body: fd }));
  ok(imp.status === 200 && imp.body?.data?.upserted >= 6, `매출 Import 200 upserted=${imp.body?.data?.upserted}`);

  // ── GET 누적 8,210,600 ──
  const get = await J(await fetch(`${BASE}/api/sales?plantId=${plantId}&year=2026`));
  const months = get.body?.data?.months ?? [];
  ok(near(months[5]?.cumulative, 8210600), `6월 누적 = 8,210,600 (실제 ${months[5]?.cumulative})`);
  ok(near(get.body?.data?.totalCumulative, 8210600), `연 누적 = 8,210,600 (실제 ${get.body?.data?.totalCumulative})`);
  ok(months[0]?.momPercent === null, `1월 전월대비 null (실제 ${months[0]?.momPercent})`);

  // ── 재Import 멱등 ──
  const fd2 = new FormData();
  fd2.append("plantId", plantId); fd2.append("year", "2026");
  fd2.append("file", new Blob([buf]), "fx.xlsx");
  await fetch(`${BASE}/api/sales/import`, { method: "POST", body: fd2 });
  const get2 = await J(await fetch(`${BASE}/api/sales?plantId=${plantId}&year=2026`));
  ok(near(get2.body?.data?.totalCumulative, 8210600), `재Import 후 누적 여전히 8,210,600 (실제 ${get2.body?.data?.totalCumulative})`);

  // ── PUT(6월 동일값) → 200, 누적 불변 ──
  const put = await J(await fetch(`${BASE}/api/sales`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plantId, year: 2026, months: [{ month: 6, amount: 20600 }] }),
  }));
  ok(put.status === 200 && near(put.body?.data?.totalCumulative, 8210600), `PUT 200 누적 8,210,600 (실제 ${put.status}/${put.body?.data?.totalCumulative})`);

  // ── Export 왕복 ──
  const exp = await fetch(`${BASE}/api/sales/export?plantId=${plantId}&year=2026`);
  const wb = XLSX.read(new Uint8Array(await exp.arrayBuffer()), { type: "array" });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["매출"]);
  ok(near(Number(rows[5]?.["누적매출액(천원)"]), 8210600), `Export 6월 누적 = 8,210,600 (실제 ${rows[5]?.["누적매출액(천원)"]})`);

  // ── 목표 GET(시드 2026) ──
  const tg = await J(await fetch(`${BASE}/api/targets?plantId=${plantId}&year=2026`));
  ok(tg.body?.data?.exists === true, `목표 존재`);
  ok(near(tg.body?.data?.target?.amounts?.total, 191100), `목표 총액 = 191,100 (19,110,000×1%) (실제 ${tg.body?.data?.target?.amounts?.total})`);
  ok(near(tg.body?.data?.target?.totalRatioPct, 1) && tg.body?.data?.target?.ratioWarning === false, `비율합 1%·경고없음`);

  // ── 목표 PUT: 비율합 0.9% → 경고, 이후 1%로 복원 ──
  const putBad = await J(await fetch(`${BASE}/api/targets`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plantId, year: 2026, targetSales: 19110000, ratioA: 0.003, ratioP: 0.003, ratioIF: 0.0005, ratioEF: 0.0025 }),
  }));
  ok(putBad.body?.data?.target?.ratioWarning === true, `비율합 0.9% → ratioWarning true (실제 ${putBad.body?.data?.target?.ratioWarning})`);
  const restore = await J(await fetch(`${BASE}/api/targets`, {
    method: "PUT", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plantId, year: 2026, targetSales: 19110000, ratioA: 0.003, ratioP: 0.0045, ratioIF: 0.0005, ratioEF: 0.002 }),
  }));
  ok(restore.body?.data?.target?.ratioWarning === false, `복원 후 경고없음`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
