/**
 * app/api/tasks/[id]/route.ts  — 과제 수정·삭제 (EDITOR+, 부서 스코프)
 * 역할: PATCH(부분 수정) / DELETE — 가드+AuditLog
 * 연결: lib/zod/task / DB Task / lib/db/tenant(부서 가드·감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), EDITOR는 자기 부서 건만 쓰기, AuditLog
 * ⛔말것: 부서권한 바디 신뢰 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, assertDeptWritable, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { TaskPatch } from "@/lib/zod/task";

const TASK_SELECT = {
  id: true, deptId: true, title: true, category: true, ownerName: true,
  dueDate: true, progressPct: true, status: true, createdAt: true,
  dept: { select: { name: true } },
} as const;

async function loadOwned(orgId: string, id: string) {
  const t = await prisma.task.findFirst({ where: { id, orgId }, select: { id: true, deptId: true } });
  if (!t) throw new NotFoundError("과제를 찾을 수 없습니다");
  return t;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;
  const existing = await loadOwned(session.orgId, id);
  assertDeptWritable(session, existing.deptId);
  const body = TaskPatch.parse(await req.json());
  if (body.deptId && body.deptId !== existing.deptId) {
    await assertDeptInOrg(session.orgId, body.deptId);
    assertDeptWritable(session, body.deptId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.task.update({
      where: { id },
      data: {
        ...(body.deptId !== undefined ? { deptId: body.deptId } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.ownerName !== undefined ? { ownerName: body.ownerName } : {}),
        ...(body.dueDate !== undefined ? { dueDate: body.dueDate ? new Date(`${body.dueDate}T00:00:00.000Z`) : null } : {}),
        ...(body.progressPct !== undefined ? { progressPct: body.progressPct } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      },
      select: TASK_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "Task", targetId: id, diff: { changed: Object.keys(body) },
    });
    return row;
  });
  return ok({ ...updated, dueDate: updated.dueDate ? updated.dueDate.toISOString().slice(0, 10) : null, deptName: updated.dept.name });
});

export const DELETE = handle(async (_req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;
  const existing = await loadOwned(session.orgId, id);
  assertDeptWritable(session, existing.deptId);

  await prisma.$transaction(async (tx) => {
    await tx.task.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "Task", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
