/**
 * lib/serialize/sales.ts
 * 역할: MonthlySales 행(월·매출액) → 12개월 배열 + 누적·전월대비(%) 계산(저장값 아님). 매출 GET·Export 공용
 * 연결: app/api/sales/route.ts(GET)·export / lib/calc/formulas(cumulativeSales·momPercent) / DB구성 MonthlySales
 * ✅할것: 없는 달은 amount 0으로 채워 12행 보장, 누적=1월~해당월 합, 전월대비=전월0/없음이면 null("-")
 * ⛔말것: 엑셀 D(누적)·E(전월대비)열 신뢰 금지(계산). 반올림/표시 포맷 금지(표시층 담당)
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { momPercent } from "@/lib/calc/formulas";

export interface SalesMonthRow {
  month: number; // 1~12
  amount: number; // 천원(입력)
  cumulative: number; // 1~해당월 누적(계산)
  momPercent: number | null; // 전월대비 %(계산, 전월 0/없음 → null)
}

/** (month, amount) 목록 → 12개월 배열(누적·전월대비 포함). */
export function buildSalesYear(entries: { month: number; amount: number }[]): SalesMonthRow[] {
  const byMonth = new Map(entries.map((e) => [e.month, e.amount]));
  const out: SalesMonthRow[] = [];
  let cum = 0;
  let prev: number | null = null;
  for (let m = 1; m <= 12; m++) {
    const amount = byMonth.get(m) ?? 0;
    cum += amount;
    out.push({ month: m, amount, cumulative: cum, momPercent: momPercent(amount, prev) });
    prev = amount;
  }
  return out;
}
