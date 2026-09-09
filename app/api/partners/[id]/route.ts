/**
 * app/api/partners/[id]/route.ts  — 협력사·고객사 수정·삭제 (ADMIN)
 * 역할: PATCH(부분 수정, code 불변) / DELETE
 * 연결: lib/zod/partner / DB Partner / lib/db/tenant(감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 쓰기 ADMIN+AuditLog
 * ⛔말것: code 변경 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PartnerPatch } from "@/lib/zod/partner";

const PARTNER_SELECT = {
  id: true, code: true, name: true, type: true, bizNo: true, contact: true, active: true,
} as const;

async function loadOwned(orgId: string, id: string) {
  const p = await prisma.partner.findFirst({ where: { id, orgId }, select: { id: true, code: true } });
  if (!p) throw new NotFoundError("협력사를 찾을 수 없습니다");
  return p;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = PartnerPatch.parse(await req.json());

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.partner.update({ where: { id }, data: body, select: PARTNER_SELECT });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "Partner", targetId: id, diff: { changed: Object.keys(body) },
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

  await prisma.$transaction(async (tx) => {
    await tx.partner.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "Partner", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
