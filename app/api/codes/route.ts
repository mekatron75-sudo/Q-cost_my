/**
 * app/api/codes/route.ts  — 화면 code(Q-cost 체계)
 * 역할: GET(34+커스텀 코드 목록, 분류·코드순) / POST(ADMIN 신규 코드, 중복 409)
 * 연결: lib/zod/code / lib/serialize/code(정렬) / DB구성 QcostCode(@@unique orgId,code)
 * ✅할것: 조회 orgId 조건, 생성은 ADMIN + 중복코드 409 + AuditLog
 * ⛔말것: orgId 바디 신뢰 금지, code 중복 무시 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CodeCreate } from "@/lib/zod/code";
import { sortCodes } from "@/lib/serialize/code";

const CODE_SELECT = {
  id: true, category: true, code: true, name: true,
  definition: true, formula: true, cycle: true, ownerDept: true, active: true,
} as const;

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const rows = await prisma.qcostCode.findMany({
    where: { orgId: session.orgId },
    select: CODE_SELECT,
  });
  return ok({ codes: sortCodes(rows), count: rows.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = CodeCreate.parse(await req.json());

  const dup = await prisma.qcostCode.findFirst({
    where: { orgId: session.orgId, code: body.code },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 코드입니다: ${body.code}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.qcostCode.create({
      data: {
        orgId: session.orgId,
        category: body.category,
        code: body.code,
        name: body.name,
        definition: body.definition ?? null,
        formula: body.formula ?? null,
        cycle: body.cycle,
        ownerDept: body.ownerDept ?? null,
      },
      select: CODE_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "QcostCode", targetId: row.id, diff: { code: body.code },
    });
    return row;
  });

  return ok(created, 201);
});
