/**
 * lib/calc/formulas.ts
 * 역할: Q-cost 계산 엔진(정본) — 인건비·건합계·분류합·비율·목표금액·누적매출·전월대비·KPI 4종. DB구성 §3 + PRD §4.
 * 연결: /api/dashboard·trend·analytics·report(GET 계산), /api/cost-entries(행별 laborCost·total), lib/calc/agg.ts
 * ✅할것: 계산은 오직 여기서. 단위는 전부 천원(number). null 입력 방어. 반올림은 표시층(format.ts)에서만.
 * ⛔말것: 계산 결과를 DB에 저장 금지. 여기서 DB·Prisma 접근 금지(순수 함수). 목업 상수 금지.
 * 최근변경: 2026-08-24 KPI에 conformanceRatio(매출 대비 예방/평가 비용 비율 = (A+P)/목표매출×100) 추가
 */

export type Category = "A" | "P" | "IF" | "EF";

/** 분류별 합계 + 총합 (천원) */
export interface CategorySums {
  A: number;
  P: number;
  IF: number;
  EF: number;
  total: number;
}

/** 계산 입력용 비용 건(=CostEntry의 계산 관련 필드만). 금액은 천원. */
export interface CostLike {
  category: Category; // QcostCode.category 조인으로 파생
  hours?: number | null;
  headcount?: number | null;
  rate?: number | null;
  materialCost?: number | null;
  outsourceCost?: number | null;
  travelCost?: number | null;
  feeCost?: number | null;
  disposalCost?: number | null;
  etcCost?: number | null;
}

const n = (v: number | null | undefined): number => (v == null ? 0 : Number(v));

/** L열 인건비 = 투입시간 × 투입인원 × 임률. 셋 중 하나라도 null이면 0. */
export function laborCost(
  hours: number | null | undefined,
  headcount: number | null | undefined,
  rate: number | null | undefined,
): number {
  if (hours == null || headcount == null || rate == null) return 0;
  return Number(hours) * Number(headcount) * Number(rate);
}

/** S열 건 합계 = 인건비 + 자재+외주+출장+수수료+폐기+기타. */
export function entryTotal(e: CostLike): number {
  return (
    laborCost(e.hours, e.headcount, e.rate) +
    n(e.materialCost) +
    n(e.outsourceCost) +
    n(e.travelCost) +
    n(e.feeCost) +
    n(e.disposalCost) +
    n(e.etcCost)
  );
}

/** 분류별 합계 — 건들을 category로 묶어 합산(각 건은 entryTotal). */
export function sumByCategory(entries: CostLike[]): CategorySums {
  const s: CategorySums = { A: 0, P: 0, IF: 0, EF: 0, total: 0 };
  for (const e of entries) {
    const t = entryTotal(e);
    s[e.category] += t;
    s.total += t;
  }
  return s;
}

/** 분류별 비율(%) = 각 분류 ÷ 총합 × 100. 총합 0이면 전부 0. */
export function categoryRatios(s: CategorySums): CategorySums {
  if (s.total === 0) return { A: 0, P: 0, IF: 0, EF: 0, total: 0 };
  return {
    A: (s.A / s.total) * 100,
    P: (s.P / s.total) * 100,
    IF: (s.IF / s.total) * 100,
    EF: (s.EF / s.total) * 100,
    total: 100,
  };
}

export interface TargetRatios {
  ratioA: number; // 0.003 형태(비율, %아님)
  ratioP: number;
  ratioIF: number;
  ratioEF: number;
}

/** 분류별 목표금액 = 목표 누적매출 × 분류 비율. total = 합. */
export function targetAmounts(targetSales: number, r: TargetRatios): CategorySums {
  const A = targetSales * r.ratioA;
  const P = targetSales * r.ratioP;
  const IF = targetSales * r.ratioIF;
  const EF = targetSales * r.ratioEF;
  return { A, P, IF, EF, total: A + P + IF + EF };
}

/** 목표 총비율(%) = (ratioA+P+IF+EF) × 100. (기본 1%) */
export function targetTotalRatioPct(r: TargetRatios): number {
  return (r.ratioA + r.ratioP + r.ratioIF + r.ratioEF) * 100;
}

/** 누적매출 = 1월~기준월 매출 합. months: {month, amount}. */
export function cumulativeSales(
  months: { month: number; amount: number | null | undefined }[],
  uptoMonth: number,
): number {
  return months
    .filter((m) => m.month <= uptoMonth)
    .reduce((acc, m) => acc + n(m.amount), 0);
}

/** 전월대비(%) = (당월-전월)÷전월×100. 전월 0이면 null(표시 "-"). */
export function momPercent(
  current: number | null | undefined,
  prev: number | null | undefined,
): number | null {
  const p = n(prev);
  if (p === 0) return null;
  return ((n(current) - p) / p) * 100;
}

// ── KPI 3종 (PRD §4 정본, 분모 = 목표 누적매출) ──────────────────────────

/** 매출 대비 실패비용 비율(%) = (IF누적 + EF누적) ÷ 분모 × 100. */
export function failureRatioPct(ifCum: number, efCum: number, denomSales: number): number {
  if (denomSales === 0) return 0;
  return ((ifCum + efCum) / denomSales) * 100;
}

/** 매출 대비 예방/평가 비용 비율(%) = (A누적 + P누적) ÷ 분모 × 100. */
export function conformanceRatioPct(aCum: number, pCum: number, denomSales: number): number {
  if (denomSales === 0) return 0;
  return ((aCum + pCum) / denomSales) * 100;
}

/** 매출 대비 총품질비용 비율(%) = 총Q-cost누적 ÷ 분모 × 100. */
export function totalQcostRatioPct(totalCum: number, denomSales: number): number {
  if (denomSales === 0) return 0;
  return (totalCum / denomSales) * 100;
}

/** 목표 달성률(%) = 실적비율 ≤ 목표비율 → 100, 초과 시 목표÷실적×100. */
export function achievementPct(actualRatioPct: number, targetRatioPct: number): number {
  if (actualRatioPct <= targetRatioPct) return 100;
  return (targetRatioPct / actualRatioPct) * 100;
}

export interface Kpi {
  failureRatio: number;
  conformanceRatio: number;
  totalRatio: number;
  achievement: number;
}

/** KPI 일괄 계산. cum=누적 분류합, denomSales=목표 누적매출, r=목표 비율. */
export function computeKpi(cum: CategorySums, denomSales: number, r: TargetRatios): Kpi {
  const totalRatio = totalQcostRatioPct(cum.total, denomSales);
  return {
    failureRatio: failureRatioPct(cum.IF, cum.EF, denomSales),
    conformanceRatio: conformanceRatioPct(cum.A, cum.P, denomSales),
    totalRatio,
    achievement: achievementPct(totalRatio, targetTotalRatioPct(r)),
  };
}
