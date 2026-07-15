/**
 * app/api/plants/[id]/route.ts  — 공장 수정·삭제 (ADMIN)
 * 역할: PATCH(name 수정, 중복 409) / DELETE(하위 데이터 있으면 409)
 * 연결: lib/zod/plant / DB구성 Plant(CostEntry·MonthlySales·AnnualTarget·RateItem·MonthClose 참조) / lib/db/tenant(audit)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 하위 참조 있으면 삭제 409, 쓰기 ADMIN+AuditLog
 * ⛔말것: 참조 무시한 삭제 금지, orgId 바디 신뢰 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PlantPatch } from "@/lib/zod/plant";

async function loadOwned(orgId: string, id: string) {
  const p = await prisma.plant.findFirst({ where: { id, orgId }, select: { id: true, name: true } });
  if (!p) throw new NotFoundError("공장을 찾을 수 없습니다");
  return p;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = PlantPatch.parse(await req.json());

  const dup = await prisma.plant.findFirst({
    where: { orgId: session.orgId, name: body.name, NOT: { id } },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 공장명입니다: ${body.name}`);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.plant.update({ where: { id }, data: { name: body.name }, select: { id: true, name: true } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "Plant", targetId: id, diff: { name: body.name },
    });
    return row;
  });
  return ok(updated);
});

export const DELETE = handle(async (_req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);

  const [entry, sales, target, rate, close] = await Promise.all([
    prisma.costEntry.findFirst({ where: { orgId: session.orgId, plantId: id }, select: { id: true } }),
    prisma.monthlySales.findFirst({ where: { orgId: session.orgId, plantId: id }, select: { id: true } }),
    prisma.annualTarget.findFirst({ where: { orgId: session.orgId, plantId: id }, select: { id: true } }),
    prisma.rateItem.findFirst({ where: { orgId: session.orgId, plantId: id }, select: { id: true } }),
    prisma.monthClose.findFirst({ where: { orgId: session.orgId, plantId: id }, select: { id: true } }),
  ]);
  if (entry || sales || target || rate || close) {
    throw new ConflictError("하위 데이터(비용·매출·목표·임률·마감)가 있는 공장은 삭제할 수 없습니다");
  }

  await prisma.$transaction(async (tx) => {
    await tx.plant.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "Plant", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
