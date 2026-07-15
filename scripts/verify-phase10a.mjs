/**
 * scripts/verify-phase10a.mjs — Phase 10a(code·rate 마스터 화면) API·권한 실측(개발 DB)
 * 실행: dev(PORT=3111) → node --env-file=.env scripts/verify-phase10a.mjs
 * 검증: SSR 200 · codes CRUD(ADMIN) · 권한게이팅(VIEWER/EDITOR/MANAGER) · 409(중복·사용중) · rate 왕복(값 보존)
 * ⛔ 신규 API 없음 — 기존 /api/codes·/api/rates 계약만 사용. 테스트 코드는 생성 후 삭제(멱등, 잔여 없음).
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));

function hdr(role) { return role ? { "x-qcost-debug-role": role } : {}; }
async function jget(url, role) {
  const r = await fetch(BASE + url, { headers: hdr(role) });
  return { status: r.status, body: await r.json() };
}
async function jsend(url, method, body, role) {
  const r = await fetch(BASE + url, {
    method,
    headers: { "Content-Type": "application/json", ...hdr(role) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;

  // 1. SSR
  ok((await fetch(`${BASE}/code`)).status === 200, "SSR /code 200");
  ok((await fetch(`${BASE}/rate`)).status === 200, "SSR /rate 200");

  // 2. codes 목록(표준 34+)
  const codes = await jget("/api/codes");
  ok(codes.status === 200 && codes.body.data.count >= 34, `GET /api/codes ${codes.body.data?.count}개 (>=34)`);

  // 3. 권한 게이팅 — VIEWER는 code 쓰기 403
  const vpost = await jsend("/api/codes", "POST", { category: "A", code: "ZZVIEW", name: "x" }, "VIEWER");
  ok(vpost.status === 403, `VIEWER POST /api/codes 403 (실제 ${vpost.status})`);

  // 4. ADMIN CRUD 왕복(생성→수정→삭제)
  const cr = await jsend("/api/codes", "POST", { category: "A", code: "ZZTEST1", name: "테스트-신규", cycle: "MONTHLY" });
  ok(cr.status === 201 && cr.body.data?.code === "ZZTEST1", `ADMIN POST /api/codes 201`);
  const id = cr.body.data?.id;
  const pa = await jsend(`/api/codes/${id}`, "PATCH", { name: "테스트-수정", active: false });
  ok(pa.status === 200 && pa.body.data?.name === "테스트-수정" && pa.body.data?.active === false, `ADMIN PATCH name·active 반영`);
  const de = await jsend(`/api/codes/${id}`, "DELETE");
  ok(de.status === 200 && de.body.data?.deleted === 1, `ADMIN DELETE code(미사용) 200`);

  // 5. 중복 코드 409
  const existing = codes.body.data.codes[0].code;
  const dup = await jsend("/api/codes", "POST", { category: "A", code: existing, name: "dup" });
  ok(dup.status === 409, `중복 코드 POST 409 (${existing})`);

  // 6. 사용 중 코드 삭제 409
  const used = await prisma.costEntry.findFirst({ where: { orgId: (await prisma.organization.findFirst()).id }, select: { codeId: true, code: { select: { code: true } } } });
  const inUse = await jsend(`/api/codes/${used.codeId}`, "DELETE");
  ok(inUse.status === 409, `사용 중 코드 삭제 409 (${used.code.code})`);

  // 7. rate 권한 게이팅
  const rv = await jget(`/api/rates?plantId=${plantId}`, "VIEWER");
  ok(rv.status === 403, `VIEWER GET /api/rates 403 (실제 ${rv.status})`);
  const red = await jget(`/api/rates?plantId=${plantId}`, "EDITOR");
  ok(red.status === 403, `EDITOR GET /api/rates 403 (실제 ${red.status})`);
  const rm = await jget(`/api/rates?plantId=${plantId}`, "MANAGER");
  ok(rm.status === 200 && rm.body.data?.confidential === true, `MANAGER GET /api/rates 200·confidential`);

  // 8. rate 쓰기 권한 — MANAGER는 PUT 403(쓰기 전 차단, 오염 없음)
  const mput = await jsend("/api/rates", "PUT", { plantId, items: [{ group: "S", code: "ZZRATE", name: "x", value: 1 }] }, "MANAGER");
  ok(mput.status === 403, `MANAGER PUT /api/rates 403 (실제 ${mput.status})`);

  // 9. rate 쓰기 왕복(ADMIN) — 기존 항목 동일값 재upsert(오염 없음), 값 보존 확인
  const items = rm.body.data.items;
  if (items.length > 0) {
    const it = items[0];
    const put = await jsend("/api/rates", "PUT", { plantId, items: [{ group: it.group, code: it.code, name: it.name, value: it.value, unit: it.unit, note: it.note }] });
    ok(put.status === 200 && put.body.data?.upserted === 1, `ADMIN PUT /api/rates upsert 1 (${it.code})`);
    const after = await jget(`/api/rates?plantId=${plantId}`, "ADMIN");
    const same = after.body.data.items.find((x) => x.code === it.code);
    ok(same && same.value === it.value && after.body.data.count === rm.body.data.count, `rate ${it.code} 값·건수 보존(왕복 후 오염 없음)`);
  } else {
    ok(true, "rate 항목 없음 — 쓰기 왕복 생략");
  }

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
