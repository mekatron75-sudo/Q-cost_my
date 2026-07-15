/**
 * scripts/verify-phase4a.mjs — Phase 4a cost-entries CRUD·가드 실측 왕복 검증(개발 DB 대상, 자기정리)
 * 실행: 1) dev 서버 기동(PORT=3111)  2) node --env-file=.env scripts/verify-phase4a.mjs
 * 검증: POST→GET(summary/계산)→PATCH→계산필드400→마감423→DELETE. 생성물은 끝에 정리.
 */
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));

async function j(res) { return { status: res.status, body: await res.json().catch(() => null) }; }

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, plants: { take: 1, select: { id: true } } } });
  const plantId = org.plants[0].id;
  const dept = await prisma.department.findFirst({ where: { orgId: org.id, name: "품질" }, select: { id: true } });
  const code = await prisma.qcostCode.findFirst({ where: { orgId: org.id, code: "P1" }, select: { id: true } });
  console.log("seed ids:", { plantId, deptId: dept.id, codeId: code.id });

  const ym = "2026-06";
  let createdId = null;
  try {
    // 1) POST — hours2×hc3×rate4=labor24, +자재10+출장5+기타1 = total 40
    const post = await j(await fetch(`${BASE}/api/cost-entries`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plantId, deptId: dept.id, codeId: code.id, occurredOn: "2026-06-09", detail: "4a검증", hours: 2, headcount: 3, rate: 4, materialCost: 10, travelCost: 5, etcCost: 1 }),
    }));
    ok(post.status === 201, `POST 201 (실제 ${post.status})`);
    ok(post.body?.data?.laborCost === 24, `laborCost=24 (실제 ${post.body?.data?.laborCost})`);
    ok(post.body?.data?.total === 40, `total=40 (실제 ${post.body?.data?.total})`);
    ok(post.body?.data?.category === "P", `category=P (실제 ${post.body?.data?.category})`);
    createdId = post.body?.data?.id;

    // 2) GET — summary에 방금 건 반영
    const get = await j(await fetch(`${BASE}/api/cost-entries?plantId=${plantId}&yearMonth=${ym}&deptId=${dept.id}`));
    ok(get.status === 200, `GET 200 (실제 ${get.status})`);
    const mine = get.body?.data?.rows?.find((r) => r.id === createdId);
    ok(!!mine && mine.total === 40, `GET 행 total=40`);
    ok(get.body?.data?.summary?.P >= 40, `summary.P ≥ 40 (실제 ${get.body?.data?.summary?.P})`);

    // 3) PATCH — 자재 10→20 이면 total 50
    const patch = await j(await fetch(`${BASE}/api/cost-entries/${createdId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ materialCost: 20, detail: "수정됨" }),
    }));
    ok(patch.status === 200 && patch.body?.data?.total === 50, `PATCH total=50 (실제 ${patch.status}/${patch.body?.data?.total})`);

    // 4) 계산필드 전송 → 400 VALIDATION
    const badCalc = await j(await fetch(`${BASE}/api/cost-entries`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plantId, deptId: dept.id, codeId: code.id, occurredOn: "2026-06-09", detail: "x", laborCost: 999 }),
    }));
    ok(badCalc.status === 400 && badCalc.body?.error?.code === "VALIDATION", `계산필드 400 VALIDATION (실제 ${badCalc.status}/${badCalc.body?.error?.code})`);

    // 5) 마감월 가드 — MonthClose 생성 후 POST → 423, 정리
    await prisma.monthClose.create({ data: { orgId: org.id, plantId, yearMonth: ym, closedBy: "verify" } });
    const locked = await j(await fetch(`${BASE}/api/cost-entries`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plantId, deptId: dept.id, codeId: code.id, occurredOn: "2026-06-15", detail: "잠김", materialCost: 1 }),
    }));
    ok(locked.status === 423 && locked.body?.error?.code === "MONTH_LOCKED", `마감월 423 MONTH_LOCKED (실제 ${locked.status}/${locked.body?.error?.code})`);
    // 마감 중이면 삭제도 423
    const delLocked = await j(await fetch(`${BASE}/api/cost-entries/${createdId}`, { method: "DELETE" }));
    ok(delLocked.status === 423, `마감월 DELETE 423 (실제 ${delLocked.status})`);
    await prisma.monthClose.deleteMany({ where: { orgId: org.id, plantId, yearMonth: ym } });

    // 6) 404 — 없는 id
    const nf = await j(await fetch(`${BASE}/api/cost-entries/nonexistent-id`, { method: "DELETE" }));
    ok(nf.status === 404, `없는 id DELETE 404 (실제 ${nf.status})`);

    // 7) DELETE — 정상
    const del = await j(await fetch(`${BASE}/api/cost-entries/${createdId}`, { method: "DELETE" }));
    ok(del.status === 200 && del.body?.data?.deleted === 1, `DELETE 200 deleted=1 (실제 ${del.status})`);
    createdId = null;
  } finally {
    if (createdId) await prisma.costEntry.deleteMany({ where: { id: createdId } });
    await prisma.monthClose.deleteMany({ where: { orgId: org.id, plantId, yearMonth: ym } });
  }

  console.log(`\n결과: ${pass} pass / ${fail} fail`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
