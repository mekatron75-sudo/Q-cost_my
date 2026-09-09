/**
 * app/api/issues/[id]/route.ts  — 이슈 수정·삭제 (EDITOR+, 부서 스코프)
 * 역할: PATCH(부분 수정) / DELETE — 가드+AuditLog
 * 연결: lib/zod/issue / DB Issue / lib/db/tenant(부서 가드·감사)
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), EDITOR는 자기 부서 건만 쓰기, AuditLog
 * ⛔말것: 부서권한 바디 신뢰 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, assertDeptWritable, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { IssuePatch } from "@/lib/zod/issue";

const ISSUE_SELECT = {
  id: true, deptId: true, occurredOn: true, title: true, description: true,
  pafProblemId: true, pafAreaId: true, pafFailureId: true, costEntryId: true, status: true,
  dept: { select: { name: true } },
  pafProblem: { select: { name: true } },
  pafArea: { select: { name: true } },
  pafFailure: { select: { name: true } },
} as const;

function toOut<T extends { occurredOn: Date; dept: { name: string }; pafProblem: { name: string } | null; pafArea: { name: string } | null; pafFailure: { name: string } | null }>(r: T) {
  return {
    ...r,
    occurredOn: r.occurredOn.toISOString().slice(0, 10),
    deptName: r.dept.name,
    problemName: r.pafProblem?.name ?? null,
    areaName: r.pafArea?.name ?? null,
    failureName: r.pafFailure?.name ?? null,
  };
}

async function loadOwned(orgId: string, id: string) {
  const i = await prisma.issue.findFirst({ where: { id, orgId }, select: { id: true, deptId: true } });
  if (!i) throw new NotFoundError("이슈를 찾을 수 없습니다");
  return i;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;
  const existing = await loadOwned(session.orgId, id);
  assertDeptWritable(session, existing.deptId);
  const body = IssuePatch.parse(await req.json());
  if (body.deptId && body.deptId !== existing.deptId) {
    await assertDeptInOrg(session.orgId, body.deptId);
    assertDeptWritable(session, body.deptId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.issue.update({
      where: { id },
      data: {
        ...(body.deptId !== undefined ? { deptId: body.deptId } : {}),
        ...(body.occurredOn !== undefined ? { occurredOn: new Date(`${body.occurredOn}T00:00:00.000Z`) } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.pafProblemId !== undefined ? { pafProblemId: body.pafProblemId } : {}),
        ...(body.pafAreaId !== undefined ? { pafAreaId: body.pafAreaId } : {}),
        ...(body.pafFailureId !== undefined ? { pafFailureId: body.pafFailureId } : {}),
        ...(body.costEntryId !== undefined ? { costEntryId: body.costEntryId } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      },
      select: ISSUE_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "Issue", targetId: id, diff: { changed: Object.keys(body) },
    });
    return row;
  });
  return ok(toOut(updated));
});

export const DELETE = handle(async (_req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;
  const existing = await loadOwned(session.orgId, id);
  assertDeptWritable(session, existing.deptId);

  await prisma.$transaction(async (tx) => {
    await tx.issue.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "DELETE", table: "Issue", targetId: id,
    });
  });
  return ok({ deleted: 1 });
});
