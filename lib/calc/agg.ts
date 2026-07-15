/**
 * lib/calc/agg.ts
 * 역할: Q-cost 집계 빌더(정본) — 엑셀 DASHBOARD·월별추이·부서집계·PAF구조를 formulas로 재현(순수 함수)
 * 연결: /api/dashboard·trend·analytics(dept·paf)·report(GET 계산) / lib/calc/formulas / 검증 tests/agg-dashboard
 * ✅할것: 계산은 formulas만 사용, 단위 천원. 금월=해당 yearMonth, 누적=같은 해 1월~기준월. DB 접근 금지
 * ⛔말것: 집계 결과 DB 저장 금지, 목업 상수 금지, 반올림은 표시층에서만
 * 최근변경: 2026-07-15 Phase 6 최초 작성 — DASHBOARD 실측 골든과 소수점 대조
 */
import {
  type Category,
  type CategorySums,
  type CostLike,
  type TargetRatios,
  sumByCategory,
  categoryRatios,
  computeKpi,
  targetAmounts,
  type Kpi,
} from "@/lib/calc/formulas";

/** 집계 입력 건 = 계산 필드(CostLike) + 귀속 월·부서. */
export interface AggEntry extends CostLike {
  yearMonth: string; // "YYYY-MM"
  deptName: string;
}

const monthNum = (ym: string): number => parseInt(ym.slice(5, 7), 10);
const yearStr = (ym: string): string => ym.slice(0, 4);
const ymOf = (year: number, m: number): string => `${year}-${String(m).padStart(2, "0")}`;

/** 해당 월(금월) 건만. */
export function monthEntries<T extends { yearMonth: string }>(entries: T[], refYm: string): T[] {
  return entries.filter((e) => e.yearMonth === refYm);
}
/** 같은 해 1월~기준월(누적) 건만. */
export function cumulativeEntries<T extends { yearMonth: string }>(entries: T[], refYm: string): T[] {
  const y = yearStr(refYm);
  const rm = monthNum(refYm);
  return entries.filter((e) => yearStr(e.yearMonth) === y && monthNum(e.yearMonth) <= rm);
}

export interface SumsWithRatio extends CategorySums {
  ratio: CategorySums; // 각 분류/총합 × 100 (총=100)
}
function withRatio(entries: CostLike[]): SumsWithRatio {
  const s = sumByCategory(entries);
  return { ...s, ratio: categoryRatios(s) };
}

// ── 월별추이 (월 × 분류) ──────────────────────────────────────
export interface TrendRow extends CategorySums {
  yearMonth: string;
}
export function buildTrend(entries: AggEntry[], year: number): TrendRow[] {
  const out: TrendRow[] = [];
  for (let m = 1; m <= 12; m++) {
    const ym = ymOf(year, m);
    out.push({ yearMonth: ym, ...sumByCategory(entries.filter((e) => e.yearMonth === ym)) });
  }
  return out;
}

// ── 부서별 집계 (부서 × 분류) ────────────────────────────────
export interface DeptRow extends CategorySums {
  dept: string;
}
/** deptNames 순서 고정(빈 부서도 0으로 포함 — DASHBOARD 2번 표와 동일). */
export function buildDept(entries: AggEntry[], deptNames: string[]): DeptRow[] {
  return deptNames.map((dept) => ({
    dept,
    ...sumByCategory(entries.filter((e) => e.deptName === dept)),
  }));
}

// ── PAF 구조 (적합=A+P vs 실패=IF+EF) ────────────────────────
export interface PafMonth {
  yearMonth: string;
  conformance: number; // A+P (예방+평가)
  failure: number; // IF+EF
  total: number;
}
export interface PafResult {
  monthly: PafMonth[];
  summary: { conformance: number; failure: number; total: number; conformanceRatio: number; failureRatio: number };
}
export function buildPaf(entries: AggEntry[], year: number): PafResult {
  const monthly: PafMonth[] = [];
  let cSum = 0, fSum = 0;
  for (let m = 1; m <= 12; m++) {
    const ym = ymOf(year, m);
    const s = sumByCategory(entries.filter((e) => e.yearMonth === ym));
    const conformance = s.A + s.P;
    const failure = s.IF + s.EF;
    monthly.push({ yearMonth: ym, conformance, failure, total: s.total });
    cSum += conformance;
    fSum += failure;
  }
  const total = cSum + fSum;
  return {
    monthly,
    summary: {
      conformance: cSum,
      failure: fSum,
      total,
      conformanceRatio: total === 0 ? 0 : (cSum / total) * 100,
      failureRatio: total === 0 ? 0 : (fSum / total) * 100,
    },
  };
}

// ── 대시보드 (DASHBOARD 1:1) ─────────────────────────────────
export interface TargetInput {
  targetSales: number;
  ratios: TargetRatios;
}
export interface DashboardResult {
  yearMonth: string;
  month: SumsWithRatio;
  cumulative: SumsWithRatio;
  target: {
    targetSales: number;
    ratios: TargetRatios;
    amounts: CategorySums; // 목표금액 = 목표매출 × 비율
    ratioPct: CategorySums; // 비율 × 100 (A 0.3 …, total 1)
  };
  byDept: DeptRow[]; // 금월 부서별
  kpi: Kpi;
  trend: TrendRow[]; // 12개월
}

export function buildDashboard(
  entries: AggEntry[],
  refYm: string,
  deptNames: string[],
  target: TargetInput,
): DashboardResult {
  const year = parseInt(yearStr(refYm), 10);
  const month = monthEntries(entries, refYm);
  const cum = cumulativeEntries(entries, refYm);
  const cumSums = sumByCategory(cum);
  const r = target.ratios;

  return {
    yearMonth: refYm,
    month: withRatio(month),
    cumulative: withRatio(cum),
    target: {
      targetSales: target.targetSales,
      ratios: r,
      amounts: targetAmounts(target.targetSales, r),
      ratioPct: {
        A: r.ratioA * 100,
        P: r.ratioP * 100,
        IF: r.ratioIF * 100,
        EF: r.ratioEF * 100,
        total: (r.ratioA + r.ratioP + r.ratioIF + r.ratioEF) * 100,
      },
    },
    byDept: buildDept(month, deptNames),
    kpi: computeKpi(cumSums, target.targetSales, r),
    trend: buildTrend(entries, year),
  };
}

export type { Category, CategorySums };
