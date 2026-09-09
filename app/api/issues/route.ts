/**
 * app/api/issues/route.ts  — 화면 issue(이슈 관리)
 * 역할: GET(부서·상태 필터 목록) / POST(EDITOR+ 신규 등록, 가드+감사)
 * 연결: lib/zod/issue / DB Issue(deptId·PAF구조분류·costEntry 선택 연계) / lib/db/tenant(부서 가드·감사)
 * ✅할것: 조회 orgId 조건, 쓰기는 EDITOR+ + assertDeptWritable(EDITOR는 자기 부서만) + AuditLog
 * ⛔말것: orgId·부서권한 바디 신뢰 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, assertDeptWritable, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { IssueCreate } from "@/lib/zod/issue";
import { workStatusEnum } from "@/lib/zod/task";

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

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const deptId = url.searchParams.get("deptId") ?? undefined;
  const statusRaw = url.searchParams.get("status") ?? undefined;
  if (statusRaw && !workStatusEnum.safeParse(statusRaw).success) {
    throw new ValidationError("status는 OPEN·IN_PROGRESS·DONE 중 하나여야 합니다");
  }
  const topRaw = url.searchParams.get("top");
  const top = topRaw ? parseInt(topRaw, 10) : undefined;
  if (topRaw && (!Number.isInteger(top) || (top as number) <= 0)) {
    throw new ValidationError("top은 양의 정수여야 합니다");
  }

  const rows = await prisma.issue.findMany({
    where: {
      orgId: session.orgId,
      ...(deptId ? { deptId } : {}),
      ...(statusRaw ? { status: statusRaw as "OPEN" | "IN_PROGRESS" | "DONE" } : {}),
    },
    select: ISSUE_SELECT,
    orderBy: [{ occurredOn: "desc" }],
    ...(top ? { take: top } : {}),
  });
  return ok({ issues: rows.map(toOut), count: rows.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const body = IssueCreate.parse(await req.json());

  await assertDeptInOrg(session.orgId, body.deptId);
  assertDeptWritable(session, body.deptId);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.issue.create({
      data: {
        orgId: session.orgId,
        deptId: body.deptId,
        occurredOn: new Date(`${body.occurredOn}T00:00:00.000Z`),
        title: body.title,
        description: body.description ?? null,
        pafProblemId: body.pafProblemId ?? null,
        pafAreaId: body.pafAreaId ?? null,
        pafFailureId: body.pafFailureId ?? null,
        costEntryId: body.costEntryId ?? null,
        status: body.status,
      },
      select: ISSUE_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "Issue", targetId: row.id, diff: { deptId: body.deptId, title: body.title },
    });
    return row;
  });

  return ok(toOut(created), 201);
});
