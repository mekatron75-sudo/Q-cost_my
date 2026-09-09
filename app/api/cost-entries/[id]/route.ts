/**
 * app/api/cost-entries/[id]/route.ts  — 화면 cost의 단건 수정·삭제
 * 역할: PATCH(부분 수정, 계산필드 재계산은 GET에서) / DELETE(삭제) — 가드+AuditLog
 * 연결: lib/session·db/tenant / zod/costEntry(부분검증) / serialize/costEntry / lib/http
 * ✅할것: 대상은 orgId+id로만 조회(타 테넌트 404), 수정/삭제 전 마감(423)·부서(403) 가드, 트랜잭션+감사
 * ⛔말것: plantId 이동 허용 금지, 계산필드 저장/수신 금지, orgId 바디 신뢰 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase B — productGroupId·pafProblemId/AreaId/FailureId(선택, null 허용) 부분수정 지원
 */
import type { Prisma } from "@prisma/client";
import { handle, ok } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import {
  assertMonthOpen,
  assertDeptWritable,
  assertDeptInOrg,
  getCodeCategory,
  audit,
} from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CostEntryPatch, deriveDate } from "@/lib/zod/costEntry";
import { serializeCostEntry, COST_ENTRY_SELECT } from "@/lib/serialize/costEntry";

/** id+orgId로 대상 로드(없으면 404). 가드에 필요한 최소 필드. */
async function loadOwned(orgId: string, id: string) {
  const e = await prisma.costEntry.findFirst({
    where: { id, orgId },
    select: { id: true, plantId: true, deptId: true, yearMonth: true },
  });
  if (!e) throw new NotFoundError("비용 건을 찾을 수 없습니다");
  return e;
}

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;

  const existing = await loadOwned(session.orgId, id);
  const body = CostEntryPatch.parse(await req.json());

  // 기존 부서 쓰기권 + (부서 이동 시) 새 부서 쓰기권·소속
  assertDeptWritable(session, existing.deptId);
  if (body.deptId && body.deptId !== existing.deptId) {
    await assertDeptInOrg(session.orgId, body.deptId);
    assertDeptWritable(session, body.deptId);
  }
  if (body.codeId) await getCodeCategory(session.orgId, body.codeId);

  // 마감 가드: 기존 월 + (발생일 변경 시) 새 월 모두 열려 있어야 함
  await assertMonthOpen(session.orgId, existing.plantId, existing.yearMonth);
  const data: Prisma.CostEntryUpdateInput = {};
  if (body.occurredOn) {
    const { date, yearMonth } = deriveDate(body.occurredOn);
    if (yearMonth !== existing.yearMonth) {
      await assertMonthOpen(session.orgId, existing.plantId, yearMonth);
    }
    data.occurredOn = date;
    data.yearMonth = yearMonth;
  }
  if (body.deptId) data.dept = { connect: { id: body.deptId } };
  if (body.codeId) data.code = { connect: { id: body.codeId } };
  if (body.detail !== undefined) data.detail = body.detail;
  // 측정필드(null 허용)와 비용필드(non-null)는 타입이 달라 분리 대입
  if (body.hours !== undefined) data.hours = body.hours;
  if (body.headcount !== undefined) data.headcount = body.headcount;
  if (body.rate !== undefined) data.rate = body.rate;
  for (const k of [
    "materialCost", "outsourceCost", "travelCost", "feeCost", "disposalCost", "etcCost",
  ] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  if (body.productGroupId !== undefined) {
    data.productGroup = body.productGroupId ? { connect: { id: body.productGroupId } } : { disconnect: true };
  }
  if (body.pafProblemId !== undefined) {
    data.pafProblem = body.pafProblemId ? { connect: { id: body.pafProblemId } } : { disconnect: true };
  }
  if (body.pafAreaId !== undefined) {
    data.pafArea = body.pafAreaId ? { connect: { id: body.pafAreaId } } : { disconnect: true };
  }
  if (body.pafFailureId !== undefined) {
    data.pafFailure = body.pafFailureId ? { connect: { id: body.pafFailureId } } : { disconnect: true };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.costEntry.update({
      where: { id },
      data,
      select: COST_ENTRY_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "UPDATE",
      table: "CostEntry",
      targetId: id,
      diff: { changed: Object.keys(body) },
    });
    return row;
  });

  return ok(serializeCostEntry(updated));
});

export const DELETE = handle(async (_req, ctx) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const { id } = await ctx.params;

  const existing = await loadOwned(session.orgId, id);
  assertDeptWritable(session, existing.deptId);
  await assertMonthOpen(session.orgId, existing.plantId, existing.yearMonth);

  await prisma.$transaction(async (tx) => {
    await tx.costEntry.delete({ where: { id } });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "DELETE",
      table: "CostEntry",
      targetId: id,
    });
  });

  return ok({ deleted: 1 });
});
