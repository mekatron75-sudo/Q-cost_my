/**
 * app/api/tasks/route.ts  — 화면 task(과제 현황)
 * 역할: GET(부서·상태 필터 목록) / POST(EDITOR+ 신규 등록, 가드+감사)
 * 연결: lib/zod/task / DB Task(deptId) / lib/db/tenant(부서 가드·감사)
 * ✅할것: 조회 orgId 조건, 쓰기는 EDITOR+ + assertDeptWritable(EDITOR는 자기 부서만) + AuditLog
 * ⛔말것: orgId·부서권한 바디 신뢰 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, assertDeptWritable, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { TaskCreate, workStatusEnum } from "@/lib/zod/task";

const TASK_SELECT = {
  id: true, deptId: true, title: true, category: true, ownerName: true,
  dueDate: true, progressPct: true, status: true, createdAt: true,
  dept: { select: { name: true } },
} as const;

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

  const rows = await prisma.task.findMany({
    where: {
      orgId: session.orgId,
      ...(deptId ? { deptId } : {}),
      ...(statusRaw ? { status: statusRaw as "OPEN" | "IN_PROGRESS" | "DONE" } : {}),
    },
    select: TASK_SELECT,
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    ...(top ? { take: top } : {}),
  });
  const out = rows.map((r) => ({ ...r, dueDate: r.dueDate ? r.dueDate.toISOString().slice(0, 10) : null, deptName: r.dept.name }));
  return ok({ tasks: out, count: out.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const body = TaskCreate.parse(await req.json());

  await assertDeptInOrg(session.orgId, body.deptId);
  assertDeptWritable(session, body.deptId);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.task.create({
      data: {
        orgId: session.orgId,
        deptId: body.deptId,
        title: body.title,
        category: body.category ?? null,
        ownerName: body.ownerName,
        dueDate: body.dueDate ? new Date(`${body.dueDate}T00:00:00.000Z`) : null,
        progressPct: body.progressPct,
        status: body.status,
      },
      select: TASK_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "Task", targetId: row.id, diff: { deptId: body.deptId, title: body.title },
    });
    return row;
  });

  return ok({ ...created, dueDate: created.dueDate ? created.dueDate.toISOString().slice(0, 10) : null, deptName: created.dept.name }, 201);
});
