/**
 * lib/query/agg.ts — 대시보드·분석용 DB 로더(집계 입력 조립)
 * 역할: CostEntry(+code.category·dept.name) → AggEntry[], 부서명 목록, 연간 목표 로드. 계산은 lib/calc/agg가 담당
 * 연결: /api/dashboard·trend·analytics·report / lib/calc/agg(AggEntry·TargetInput) / DB구성
 * ✅할것: 조회는 orgId+plantId 조건, 연도 필터(yearMonth startsWith), Decimal→number 변환
 * ⛔말것: 여기서 집계·계산 금지(로딩만), 계산값 저장 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { prisma } from "@/lib/prisma";
import type { AggEntry, TargetInput } from "@/lib/calc/agg";
import type { Category } from "@/lib/calc/formulas";

const dec = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const dec0 = (v: unknown): number => dec(v) ?? 0;

/** 해당 연도(YYYY-) 원장을 집계 입력으로 로드. */
export async function loadAggEntries(orgId: string, plantId: string, year: number): Promise<AggEntry[]> {
  const rows = await prisma.costEntry.findMany({
    where: { orgId, plantId, yearMonth: { startsWith: `${year}-` } },
    select: {
      yearMonth: true,
      hours: true, headcount: true, rate: true,
      materialCost: true, outsourceCost: true, travelCost: true,
      feeCost: true, disposalCost: true, etcCost: true,
      code: { select: { category: true } },
      dept: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    category: r.code.category as Category,
    yearMonth: r.yearMonth,
    deptName: r.dept.name,
    hours: dec(r.hours), headcount: dec(r.headcount), rate: dec(r.rate),
    materialCost: dec0(r.materialCost), outsourceCost: dec0(r.outsourceCost), travelCost: dec0(r.travelCost),
    feeCost: dec0(r.feeCost), disposalCost: dec0(r.disposalCost), etcCost: dec0(r.etcCost),
  }));
}

/** 부서명 목록(정렬 sortNo) — 부서별 표의 행 순서·빈 부서 포함용. */
export async function loadDeptNames(orgId: string): Promise<string[]> {
  const rows = await prisma.department.findMany({
    where: { orgId },
    select: { name: true },
    orderBy: { sortNo: "asc" },
  });
  return rows.map((r) => r.name);
}

/** 연간 목표(없으면 0 — KPI 분모 0 → 지표 0). */
export async function loadTarget(orgId: string, plantId: string, year: number): Promise<TargetInput> {
  const t = await prisma.annualTarget.findFirst({
    where: { orgId, plantId, year },
    select: { targetSales: true, ratioA: true, ratioP: true, ratioIF: true, ratioEF: true },
  });
  if (!t) return { targetSales: 0, ratios: { ratioA: 0, ratioP: 0, ratioIF: 0, ratioEF: 0 } };
  return {
    targetSales: Number(t.targetSales),
    ratios: {
      ratioA: Number(t.ratioA), ratioP: Number(t.ratioP),
      ratioIF: Number(t.ratioIF), ratioEF: Number(t.ratioEF),
    },
  };
}
