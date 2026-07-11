/**
 * lib/format.ts
 * 역할: 표시용 숫자 포맷 유틸 — 금액($, 천단위 콤마), 축 축약($K/$M), 퍼센트
 * 연결: KpiCard, ChartCard(축·툴팁), DataTable
 * ✅할것: 표시 전용(값 계산 금지 — 계산은 calc.ts)
 * ⛔말것: 여기서 집계·반올림 저장값 변경 금지
 * 최근변경: 2026-07-11 최초 작성
 */

/** $1,234,567 (소수 없음) */
export function fmtMoney(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

/** 축 레이블용 축약: $1.2M / $340K / $999 */
export function fmtMoneyAxis(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return "$" + (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1_000) return "$" + (n / 1_000).toFixed(0) + "K";
  return "$" + n.toFixed(0);
}

/** 24.3% (소수 1자리) */
export function fmtPct(n: number, digits = 1): string {
  return n.toFixed(digits) + "%";
}

/** 1,033 */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
