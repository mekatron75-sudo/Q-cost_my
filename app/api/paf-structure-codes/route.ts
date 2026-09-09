/**
 * app/api/paf-structure-codes/route.ts  — 화면 paf-structure-code(PAF 구조분류 마스터)
 * 역할: GET(문제/영역/고장 목록) / POST(ADMIN 신규 등록, 중복 409)
 * 연결: lib/zod/pafStructureCode / DB PafStructureCode(@@unique orgId,code) / CostEntry.pafProblemId 등 참조
 * ✅할것: 조회 orgId 조건(+dimension 필터), 생성은 ADMIN + 중복코드 409 + AuditLog
 * ⛔말것: orgId 바디 신뢰 금지, code 중복 무시 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ConflictError, ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PafStructureCodeCreate, pafDimensionEnum } from "@/lib/zod/pafStructureCode";

const PAF_CODE_SELECT = {
  id: true, dimension: true, code: true, name: true, active: true,
} as const;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const dimensionRaw = url.searchParams.get("dimension") ?? undefined;
  if (dimensionRaw && !pafDimensionEnum.safeParse(dimensionRaw).success) {
    throw new ValidationError("dimension은 PROBLEM·AREA·FAILURE 중 하나여야 합니다");
  }
  const rows = await prisma.pafStructureCode.findMany({
    where: { orgId: session.orgId, ...(dimensionRaw ? { dimension: dimensionRaw as "PROBLEM" | "AREA" | "FAILURE" } : {}) },
    select: PAF_CODE_SELECT,
    orderBy: [{ dimension: "asc" }, { code: "asc" }],
  });
  return ok({ pafStructureCodes: rows, count: rows.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = PafStructureCodeCreate.parse(await req.json());

  const dup = await prisma.pafStructureCode.findFirst({
    where: { orgId: session.orgId, code: body.code },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 코드입니다: ${body.code}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.pafStructureCode.create({
      data: {
        orgId: session.orgId,
        dimension: body.dimension,
        code: body.code,
        name: body.name,
      },
      select: PAF_CODE_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "PafStructureCode", targetId: row.id, diff: { code: body.code, dimension: body.dimension },
    });
    return row;
  });

  return ok(created, 201);
});
