/**
 * app/api/paf-structure-codes/[id]/route.ts  — PAF 구조분류 수정·삭제 (ADMIN)
 * 역할: PATCH(부분 수정, code·dimension 불변) / DELETE(사용 중이면 409 → active=false 권장)
 * 연결: lib/zod/pafStructureCode / DB PafStructureCode·CostEntry(pafProblemId/pafAreaId/pafFailureId 참조) / lib/db/tenant(감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 참조 있으면 삭제 409, 쓰기 ADMIN+AuditLog
 * ⛔말것: code·dimension 변경 금지(dimension 변경 시 기존 CostEntry 참조 FK 슬롯과 의미 불일치), 참조 무시한 삭제 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PafStructureCodePatch } from "@/lib/zod/pafStructureCode";

const PAF_CODE_SELECT = {
  id: true, dimension: true, code: true, name: true, active: true,
} as const;

async function loadOwned(orgId: string, id: string) {
  const c = await prisma.pafStructureCode.findFirst({ where: { id, orgId }, select: { id: true, code: true } });
  if (!c) throw new NotFoundError("PAF 구조분류를 찾을 수 없습니다");
  return c;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = PafStructureCodePatch.parse(await req.json());

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.pafStructureCode.update({ where: { id }, data: body, select: PAF_CODE_SELECT });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "PafStructureCode", targetId: id, diff: { changed: Object.keys(body) },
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
    where: {
      orgId: session.orgId,
      OR: [{ pafProblemId: id }, { pafAreaId: id }, { pafFailureId: id }],
    },
    select: { id: true },
  });
  if (used) throw new ConflictError("사용 중인 PAF 구조분류는 삭제할 수 없습니다. 비활성(active=false)을 사용하세요");

  await prisma.$transaction(async (tx) => {
    await tx.pafStructureCode.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "PafStructureCode", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
