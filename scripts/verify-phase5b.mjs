/**
 * scripts/verify-phase5b.mjs — Phase 5b codes·rates 실측 검증(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase5b.mjs
 * 검증: codes GET/CRUD/409/import, rates import/GET/기밀 403(VIEWER·EDITOR)/lookup(EDITOR)/PUT.
 * 역할 가드는 개발전용 헤더 x-qcost-debug-role로 낮춰 검증(Phase 11 실인증 대체).
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const J = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const asRole = (role) => ({ "x-qcost-debug-role": role });

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;
  const dir = path.resolve("data");
  const fx = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"));
  const buf = fs.readFileSync(path.join(dir, fx));

  // ── codes GET (34) ──
  const codes = await J(await fetch(`${BASE}/api/codes`));
  ok(codes.status === 200 && codes.body?.data?.count === 34, `codes GET 34 (실제 ${codes.body?.data?.count})`);
  ok(codes.body?.data?.codes?.[0]?.category === "A", `첫 코드 분류 A(정렬)`);

  // ── codes POST 신규 → 201, 중복 → 409 ──
  const post = await J(await fetch(`${BASE}/api/codes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "P", code: "P99", name: "검증용코드" }) }));
  ok(post.status === 201, `codes POST 201 (실제 ${post.status})`);
  const newId = post.body?.data?.id;
  const dup = await J(await fetch(`${BASE}/api/codes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "P", code: "P99", name: "중복" }) }));
  ok(dup.status === 409, `codes POST 중복 409 (실제 ${dup.status})`);

  // ── codes PATCH·DELETE ──
  const patch = await J(await fetch(`${BASE}/api/codes/${newId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "수정됨" }) }));
  ok(patch.status === 200 && patch.body?.data?.name === "수정됨", `codes PATCH 200`);
  const del = await J(await fetch(`${BASE}/api/codes/${newId}`, { method: "DELETE" }));
  ok(del.status === 200, `codes DELETE 200`);

  // ── 사용 중 코드 삭제 → 409 (Phase 4b 원장이 참조) ──
  const usedEntry = await prisma.costEntry.findFirst({ where: { orgId: org.id }, select: { codeId: true } });
  if (usedEntry) {
    const delUsed = await J(await fetch(`${BASE}/api/codes/${usedEntry.codeId}`, { method: "DELETE" }));
    ok(delUsed.status === 409, `사용 중 코드 삭제 409 (실제 ${delUsed.status})`);
  } else ok(false, "사용 중 코드 없음(4b 원장 필요)");

  // ── codes import → name 갱신 ──
  const fdc = new FormData(); fdc.append("file", new Blob([buf]), "fx.xlsx");
  const impc = await J(await fetch(`${BASE}/api/codes/import`, { method: "POST", body: fdc }));
  ok(impc.status === 200 && impc.body?.data?.upserted === 34, `codes import upserted 34 (실제 ${impc.body?.data?.upserted})`);
  const codes2 = await J(await fetch(`${BASE}/api/codes`));
  const a1 = codes2.body?.data?.codes?.find((c) => c.code === "A1");
  ok((a1?.name ?? "").includes("감가상각"), `A1 name 갱신(감가상각) (실제 ${a1?.name})`);

  // ── rates import → GET(ADMIN) ──
  const fdr = new FormData(); fdr.append("plantId", plantId); fdr.append("file", new Blob([buf]), "fx.xlsx");
  const impr = await J(await fetch(`${BASE}/api/rates/import`, { method: "POST", body: fdr }));
  ok(impr.status === 200 && impr.body?.data?.upserted >= 13, `rates import upserted=${impr.body?.data?.upserted} (≥13)`);
  const rget = await J(await fetch(`${BASE}/api/rates?plantId=${plantId}`));
  ok(rget.status === 200 && rget.body?.data?.confidential === true, `rates GET(ADMIN) 200 confidential`);
  const s6 = rget.body?.data?.items?.find((i) => i.code === "S6");
  ok(s6?.value === 23, `S6 임률 = 23 (실제 ${s6?.value})`);

  // ── ★기밀 가드: VIEWER·EDITOR → 403 (DoD) ──
  const vr = await J(await fetch(`${BASE}/api/rates?plantId=${plantId}`, { headers: asRole("VIEWER") }));
  ok(vr.status === 403 && vr.body?.error?.code === "FORBIDDEN", `VIEWER rates 403 FORBIDDEN (실제 ${vr.status}/${vr.body?.error?.code})`);
  const er = await J(await fetch(`${BASE}/api/rates?plantId=${plantId}`, { headers: asRole("EDITOR") }));
  ok(er.status === 403, `EDITOR rates 403 (실제 ${er.status})`);

  // ── lookup: EDITOR 허용, 값만 ──
  const lk = await J(await fetch(`${BASE}/api/rates/lookup?plantId=${plantId}&kind=tech`, { headers: asRole("EDITOR") }));
  ok(lk.status === 200 && lk.body?.data?.value === 23, `lookup tech(S6)=23 EDITOR 허용 (실제 ${lk.status}/${lk.body?.data?.value})`);
  const lk2 = await J(await fetch(`${BASE}/api/rates/lookup?plantId=${plantId}&kind=mgmt`, { headers: asRole("EDITOR") }));
  ok(lk2.body?.data?.value === 27, `lookup mgmt(S7)=27 (실제 ${lk2.body?.data?.value})`);
  const lkv = await J(await fetch(`${BASE}/api/rates/lookup?plantId=${plantId}&kind=tech`, { headers: asRole("VIEWER") }));
  ok(lkv.status === 403, `lookup VIEWER 403 (실제 ${lkv.status})`);

  // ── rates PUT(ADMIN) upsert ──
  const put = await J(await fetch(`${BASE}/api/rates`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plantId, items: [{ group: "S", code: "S6", name: "기술직 임률", value: 23, unit: "천원/Hr" }] }) }));
  ok(put.status === 200 && put.body?.data?.upserted === 1, `rates PUT(ADMIN) 200`);

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
