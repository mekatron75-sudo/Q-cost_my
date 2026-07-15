/**
 * app/api/codes/[id]/route.ts  — Q-cost 코드 수정·삭제 (ADMIN)
 * 역할: PATCH(부분 수정, code 불변) / DELETE(사용 중이면 409 → active=false 권장)
 * 연결: lib/zod/code / DB구성 QcostCode·CostEntry(codeId 참조) / lib/db/tenant(감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 참조 있으면 삭제 409, 쓰기 ADMIN+AuditLog
 * ⛔말것: code 변경 금지, 참조 무시한 삭제 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CodePatch } from "@/lib/zod/code";

const CODE_SELECT = {
  id: true, category: true, code: true, name: true,
  definition: true, formula: true, cycle: true, ownerDept: true, active: true,
} as const;

async function loadOwned(orgId: string, id: string) {
  const c = await prisma.qcostCode.findFirst({ where: { id, orgId }, select: { id: true, code: true } });
  if (!c) throw new NotFoundError("코드를 찾을 수 없습니다");
  return c;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = CodePatch.parse(await req.json());

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.qcostCode.update({ where: { id }, data: body, select: CODE_SELECT });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "QcostCode", targetId: id, diff: { changed: Object.keys(body) },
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
    where: { orgId: session.orgId, codeId: id },
    select: { id: true },
  });
  if (used) throw new ConflictError("사용 중인 코드는 삭제할 수 없습니다. 비활성(active=false)을 사용하세요");

  await prisma.$transaction(async (tx) => {
    await tx.qcostCode.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "QcostCode", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
