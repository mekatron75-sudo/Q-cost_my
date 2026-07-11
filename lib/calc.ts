/**
 * lib/calc.ts
 * 역할: revenue/profit 계산 단일 소스(SSoT) — 수식 셀 방어(1% 규칙) 포함
 * 연결: /api/import(행 저장), /api/records(단건 추가·수정), __tests__/calc.test.ts
 * ✅할것: 모든 매출액·영업이익 계산은 반드시 이 파일 함수 경유
 * ⛔말것: 다른 파일에서 qty*unitPrice*(1-discountRate) 직접 계산 금지
 * 최근변경: 2026-07-11 최초 작성
 */

/** 소수 2자리 반올림 — 십진 지수 이동으로 부동소수점 오차 방어, 0.5는 0에서 먼 쪽으로 */
export function round2(n: number): number {
  const shifted = Number(`${n}e2`);
  const rounded = Math.sign(shifted) * Math.round(Math.abs(shifted));
  return Number(`${rounded}e-2`);
}

/** 매출액 = 판매수량 × 단가 × (1 - 할인율) */
export function calcRevenue(
  quantity: number,
  unitPrice: number,
  discountRate: number
): number {
  return round2(quantity * unitPrice * (1 - discountRate));
}

/** 영업이익 = 매출액 - 매출원가 */
export function calcProfit(revenue: number, cogs: number): number {
  return round2(revenue - cogs);
}

export interface ResolveResult {
  value: number;
  /** true면 엑셀 캐시값 대신 서버 재계산값이 채택됨(경고 로그 대상) */
  recalculated: boolean;
}

/** 캐시값과 재계산값이 1% 이상 차이(또는 캐시 없음)면 재계산값 채택 */
function resolve(cached: number | null | undefined, computed: number): ResolveResult {
  if (cached == null || Number.isNaN(cached)) {
    return { value: computed, recalculated: true };
  }
  if (computed === 0) {
    return cached === 0
      ? { value: 0, recalculated: false }
      : { value: 0, recalculated: true };
  }
  const diffRatio = Math.abs(cached - computed) / Math.abs(computed);
  return diffRatio >= 0.01
    ? { value: computed, recalculated: true }
    : { value: round2(cached), recalculated: false };
}

/** 매출액 확정: 엑셀 캐시값 검증 → 1% 이상 차이 시 재계산값 */
export function resolveRevenue(
  cached: number | null | undefined,
  quantity: number,
  unitPrice: number,
  discountRate: number
): ResolveResult {
  return resolve(cached, calcRevenue(quantity, unitPrice, discountRate));
}

/** 영업이익 확정: 엑셀 캐시값 검증 → 1% 이상 차이 시 재계산값 */
export function resolveProfit(
  cached: number | null | undefined,
  revenue: number,
  cogs: number
): ResolveResult {
  return resolve(cached, calcProfit(revenue, cogs));
}
