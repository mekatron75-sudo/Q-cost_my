/**
 * app/api/product-groups/[id]/route.ts  — 제품군 수정·삭제 (ADMIN)
 * 역할: PATCH(부분 수정, code 불변) / DELETE(사용 중이면 409 → active=false 권장)
 * 연결: lib/zod/productGroup / DB ProductGroup·CostEntry(productGroupId 참조) / lib/db/tenant(감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 참조 있으면 삭제 409, 쓰기 ADMIN+AuditLog
 * ⛔말것: code 변경 금지, 참조 무시한 삭제 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { ProductGroupPatch } from "@/lib/zod/productGroup";

const PRODUCT_GROUP_SELECT = {
  id: true, code: true, name: true, vehicleType: true, modelName: true, active: true,
} as const;

async function loadOwned(orgId: string, id: string) {
  const g = await prisma.productGroup.findFirst({ where: { id, orgId }, select: { id: true, code: true } });
  if (!g) throw new NotFoundError("제품군을 찾을 수 없습니다");
  return g;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = ProductGroupPatch.parse(await req.json());

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.productGroup.update({ where: { id }, data: body, select: PRODUCT_GROUP_SELECT });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "ProductGroup", targetId: id, diff: { changed: Object.keys(body) },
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

  const used = await prisma.costEntry.findFirst({
    where: { orgId: session.orgId, productGroupId: id },
    select: { id: true },
  });
  if (used) throw new ConflictError("사용 중인 제품군은 삭제할 수 없습니다. 비활성(active=false)을 사용하세요");

  await prisma.$transaction(async (tx) => {
    await tx.productGroup.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "ProductGroup", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
