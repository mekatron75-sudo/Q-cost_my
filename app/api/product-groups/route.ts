/**
 * app/api/product-groups/route.ts  — 화면 product-group(제품군 마스터)
 * 역할: GET(제품군 목록) / POST(ADMIN 신규 제품군, 중복 409)
 * 연결: lib/zod/productGroup / DB ProductGroup(@@unique orgId,code) / CostEntry.productGroupId 참조
 * ✅할것: 조회 orgId 조건, 생성은 ADMIN + 중복코드 409 + AuditLog
 * ⛔말것: orgId 바디 신뢰 금지, code 중복 무시 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { ProductGroupCreate } from "@/lib/zod/productGroup";

const PRODUCT_GROUP_SELECT = {
  id: true, code: true, name: true, vehicleType: true, modelName: true, active: true,
} as const;

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const rows = await prisma.productGroup.findMany({
    where: { orgId: session.orgId },
    select: PRODUCT_GROUP_SELECT,
    orderBy: { code: "asc" },
  });
  return ok({ productGroups: rows, count: rows.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = ProductGroupCreate.parse(await req.json());

  const dup = await prisma.productGroup.findFirst({
    where: { orgId: session.orgId, code: body.code },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 제품군 코드입니다: ${body.code}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.productGroup.create({
      data: {
        orgId: session.orgId,
        code: body.code,
        name: body.name,
        vehicleType: body.vehicleType ?? null,
        modelName: body.modelName ?? null,
      },
      select: PRODUCT_GROUP_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "ProductGroup", targetId: row.id, diff: { code: body.code },
    });
    return row;
  });

  return ok(created, 201);
});
