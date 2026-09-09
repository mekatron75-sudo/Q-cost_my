/**
 * app/api/cost-entries/route.ts  — 화면 cost의 핵심 API (목록·생성)
 * 역할: GET(필터 조회 + 행별 laborCost·total·하단 summary 계산) / POST(단건 생성, 가드+감사)
 * 연결: lib/session·db/tenant(가드·감사) / zod/costEntry(검증) / serialize/costEntry(계산·직렬화) / lib/http(envelope)
 * ✅할것: 모든 쿼리에 orgId 조건, 계산은 formulas만, 쓰기 전 마감(423)·부서(403)·역할 가드, 생성은 트랜잭션+AuditLog
 * ⛔말것: laborCost·total DB 저장 금지, orgId를 바디에서 신뢰 금지(세션 주입), 계산필드 수신 시 400
 * 최근변경: 2026-08-24 대시보드 확장 Phase B — productGroupId·pafProblemId/AreaId/FailureId(선택) 생성 시 저장
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import {
  assertMonthOpen,
  assertDeptWritable,
  assertDeptInOrg,
  assertPlantInOrg,
  getCodeCategory,
  audit,
} from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CostEntryCreate, deriveDate } from "@/lib/zod/costEntry";
import {
  serializeCostEntry,
  COST_ENTRY_SELECT,
  type SerializedCostEntry,
} from "@/lib/serialize/costEntry";
import type { Category, CategorySums } from "@/lib/calc/formulas";

const CATEGORIES: Category[] = ["A", "P", "IF", "EF"];

/** 직렬화된 행들로 분류합 요약(행별 total 재사용 — 재계산 없음). */
function summarize(rows: SerializedCostEntry[]): CategorySums {
  const s: CategorySums = { A: 0, P: 0, IF: 0, EF: 0, total: 0 };
  for (const r of rows) {
    s[r.category] += r.total;
    s.total += r.total;
  }
  return s;
}

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");

  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");

  const yearMonth = url.searchParams.get("yearMonth") ?? undefined;
  const deptId = url.searchParams.get("deptId") ?? undefined;
  const codeId = url.searchParams.get("codeId") ?? undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;
  const categoryRaw = url.searchParams.get("category") ?? undefined;
  if (categoryRaw && !CATEGORIES.includes(categoryRaw as Category)) {
    throw new ValidationError("category는 A·P·IF·EF 중 하나여야 합니다");
  }
  const category = categoryRaw as Category | undefined;

  const entries = await prisma.costEntry.findMany({
    where: {
      orgId: session.orgId,
      plantId,
      ...(yearMonth ? { yearMonth } : {}),
      ...(deptId ? { deptId } : {}),
      ...(codeId ? { codeId } : {}),
      ...(category ? { code: { category } } : {}),
      ...(q ? { detail: { contains: q, mode: "insensitive" as const } } : {}),
    },
    select: COST_ENTRY_SELECT,
    orderBy: [{ occurredOn: "asc" }, { id: "asc" }],
  });

  const rows = entries.map(serializeCostEntry);
  return ok({ rows, count: rows.length, summary: summarize(rows) });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "EDITOR");

  const body = CostEntryCreate.parse(await req.json());
  const { date, yearMonth } = deriveDate(body.occurredOn);

  // 소속·부서·코드 검증(타 테넌트 id는 404) + EDITOR 부서 제한 + 마감월 가드
  await assertPlantInOrg(session.orgId, body.plantId);
  await assertDeptInOrg(session.orgId, body.deptId);
  assertDeptWritable(session, body.deptId);
  const category = await getCodeCategory(session.orgId, body.codeId);
  await assertMonthOpen(session.orgId, body.plantId, yearMonth);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.costEntry.create({
      data: {
        orgId: session.orgId,
        plantId: body.plantId,
        deptId: body.deptId,
        codeId: body.codeId,
        occurredOn: date,
        yearMonth,
        detail: body.detail,
        hours: body.hours,
        headcount: body.headcount,
        rate: body.rate,
        materialCost: body.materialCost,
        outsourceCost: body.outsourceCost,
        travelCost: body.travelCost,
        feeCost: body.feeCost,
        disposalCost: body.disposalCost,
        etcCost: body.etcCost,
        productGroupId: body.productGroupId ?? null,
        pafProblemId: body.pafProblemId ?? null,
        pafAreaId: body.pafAreaId ?? null,
        pafFailureId: body.pafFailureId ?? null,
        createdBy: session.userId,
      },
      select: COST_ENTRY_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "CREATE",
      table: "CostEntry",
      targetId: row.id,
      diff: { category, yearMonth, deptId: body.deptId, codeId: body.codeId },
    });
    return row;
  });

  return ok(serializeCostEntry(created), 201);
});
