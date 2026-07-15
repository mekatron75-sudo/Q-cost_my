/**
 * app/api/plants/route.ts  — 공장(Plant) 목록·생성 (org 화면)
 * 역할: GET(VIEWER, orgId 공장 목록) / POST(ADMIN, 신규 공장, 이름 중복 409)
 * 연결: lib/zod/plant / lib/db/tenant(audit) / DB구성 Plant(@@unique orgId,name) / API명세 §1
 * ✅할것: 조회·생성 모두 orgId 조건, 생성 ADMIN + 중복 409 + AuditLog
 * ⛔말것: orgId 바디 신뢰 금지, 스키마 변경 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PlantCreate } from "@/lib/zod/plant";

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const plants = await prisma.plant.findMany({
    where: { orgId: session.orgId },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return ok({ plants, count: plants.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = PlantCreate.parse(await req.json());

  const dup = await prisma.plant.findFirst({
    where: { orgId: session.orgId, name: body.name },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 공장명입니다: ${body.name}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.plant.create({
      data: { orgId: session.orgId, name: body.name },
      select: { id: true, name: true },
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "Plant", targetId: row.id, diff: { name: body.name },
    });
    return row;
  });
  return ok(created, 201);
});
