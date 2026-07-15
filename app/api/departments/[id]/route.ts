/**
 * app/api/departments/[id]/route.ts  — 부서 수정·삭제 (ADMIN)
 * 역할: PATCH(name·sortNo 수정, 중복 409) / DELETE(참조 데이터 있으면 409)
 * 연결: lib/zod/department / DB구성 Department(CostEntry·User 참조) / lib/db/tenant(audit)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), 참조(CostEntry·User) 있으면 삭제 409, 쓰기 ADMIN+AuditLog
 * ⛔말것: 참조 무시한 삭제 금지, orgId 바디 신뢰 금지, GET(부서 목록) 회귀 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { DeptPatch } from "@/lib/zod/department";

async function loadOwned(orgId: string, id: string) {
  const d = await prisma.department.findFirst({ where: { id, orgId }, select: { id: true, name: true } });
  if (!d) throw new NotFoundError("부서를 찾을 수 없습니다");
  return d;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;
  await loadOwned(session.orgId, id);
  const body = DeptPatch.parse(await req.json());

  if (body.name !== undefined) {
    const dup = await prisma.department.findFirst({
      where: { orgId: session.orgId, name: body.name, NOT: { id } },
      select: { id: true },
    });
    if (dup) throw new ConflictError(`이미 존재하는 부서명입니다: ${body.name}`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.department.update({
      where: { id },
      data: { ...(body.name !== undefined ? { name: body.name } : {}), ...(body.sortNo !== undefined ? { sortNo: body.sortNo } : {}) },
      select: { id: true, name: true, sortNo: true },
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "Department", targetId: id, diff: { changed: Object.keys(body) },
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

  const [entry, user] = await Promise.all([
    prisma.costEntry.findFirst({ where: { orgId: session.orgId, deptId: id }, select: { id: true } }),
    prisma.user.findFirst({ where: { orgId: session.orgId, deptId: id }, select: { id: true } }),
  ]);
  if (entry || user) throw new ConflictError("참조 데이터(비용 원장·소속 사용자)가 있는 부서는 삭제할 수 없습니다");

  await prisma.$transaction(async (tx) => {
    await tx.department.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "Department", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
