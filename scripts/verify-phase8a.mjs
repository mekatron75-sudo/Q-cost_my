/**
 * scripts/verify-phase8a.mjs — Phase 8a cost 입력화면 API 실측(개발 DB, 자기정리)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase8a.mjs
 * 검증: 부서조회 / 신규 POST→GET persist(새로고침 유지)→DELETE / Import dryRun(미저장 미리보기).
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const J = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;

  // 부서 조회
  const dep = (await J(await fetch(`${BASE}/api/departments`))).body?.data;
  ok(dep?.departments?.length === 6, `부서 6개 (실제 ${dep?.departments?.length})`);
  const deptId = dep.departments.find((d) => d.name === "품질").id;
  const codes = (await J(await fetch(`${BASE}/api/codes`))).body?.data;
  const codeId = codes.codes.find((c) => c.code === "P1").id;

  // 신규 저장 → GET persist → 삭제
  const before = (await J(await fetch(`${BASE}/api/cost-entries?plantId=${plantId}&yearMonth=2026-06`))).body?.data.count;
  const post = await J(await fetch(`${BASE}/api/cost-entries`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plantId, deptId, codeId, occurredOn: "2026-06-20", detail: "8a-persist검증", travelCost: 12 }),
  }));
  ok(post.status === 201, `신규 POST 201 (실제 ${post.status})`);
  const newId = post.body?.data?.id;
  const after = (await J(await fetch(`${BASE}/api/cost-entries?plantId=${plantId}&yearMonth=2026-06`))).body?.data;
  ok(after.count === before + 1 && after.rows.some((r) => r.id === newId), `신규 저장→재조회 유지(${before}→${after.count})`);
  const del = await J(await fetch(`${BASE}/api/cost-entries/${newId}`, { method: "DELETE" }));
  ok(del.status === 200, `정리 DELETE 200`);
  const restored = (await J(await fetch(`${BASE}/api/cost-entries?plantId=${plantId}&yearMonth=2026-06`))).body?.data;
  ok(restored.count === before && Math.abs(restored.summary.total - 9590) < 0.01, `정리 후 원상복구(${restored.count}건·금월 9590)`);

  // Import dryRun (미저장 미리보기)
  const dir = path.resolve("data");
  const fx = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"));
  const buf = fs.readFileSync(path.join(dir, fx));
  const cntBefore = await prisma.costEntry.count({ where: { orgId: org.id, plantId } });
  const fd = new FormData();
  fd.append("plantId", plantId); fd.append("dryRun", "1");
  fd.append("file", new Blob([buf]), "fx.xlsx");
  const dry = (await J(await fetch(`${BASE}/api/cost-entries/import`, { method: "POST", body: fd }))).body?.data;
  ok(dry?.dryRun === true && dry?.inserted === 49, `dryRun 미리보기 inserted=49 (실제 ${dry?.inserted})`);
  ok((dry?.rejected ?? []).length === 0, `dryRun 반려 0`);
  const cntAfter = await prisma.costEntry.count({ where: { orgId: org.id, plantId } });
  ok(cntBefore === cntAfter, `dryRun은 미저장(건수 불변 ${cntBefore}=${cntAfter})`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
