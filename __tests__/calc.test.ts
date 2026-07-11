/**
 * __tests__/calc.test.ts
 * 역할: F1 수식 셀 방어 — revenue/profit 재계산·1% 검증 로직 단위 테스트 (TDD: 구현보다 먼저 작성)
 * 연결: lib/calc.ts
 * ✅할것: 재계산 공식·반올림·1% 임계값 경계 검증
 * ⛔말것: DB 접근 금지(순수 함수만)
 * 최근변경: 2026-07-11 최초 작성
 */
import { describe, it, expect } from "vitest";
import {
  calcRevenue,
  calcProfit,
  resolveRevenue,
  resolveProfit,
  round2,
} from "@/lib/calc";

describe("calcRevenue — 매출액 = 수량 × 단가 × (1 - 할인율)", () => {
  it("기본 계산", () => {
    expect(calcRevenue(10, 100, 0.1)).toBe(900);
  });
  it("소수 2자리 반올림", () => {
    // 3 × 33.33 × (1-0.054) = 94.594734 → 94.59
    expect(calcRevenue(3, 33.33, 0.054)).toBe(94.59);
  });
  it("할인율 0", () => {
    expect(calcRevenue(5, 20, 0)).toBe(100);
  });
});

describe("calcProfit — 영업이익 = 매출액 - 매출원가", () => {
  it("기본 계산", () => {
    expect(calcProfit(900, 300)).toBe(600);
  });
  it("음수 이익 허용(적자)", () => {
    expect(calcProfit(100, 150.5)).toBe(-50.5);
  });
});

describe("resolveRevenue — 엑셀 캐시값 vs 재계산 (1% 규칙)", () => {
  it("캐시값 없음(null) → 재계산값", () => {
    expect(resolveRevenue(null, 10, 100, 0.1)).toEqual({
      value: 900,
      recalculated: true,
    });
  });
  it("캐시값이 재계산과 1% 미만 차이 → 캐시값 유지", () => {
    // 재계산 900, 캐시 905 (0.56% 차이) → 캐시 채택
    expect(resolveRevenue(905, 10, 100, 0.1)).toEqual({
      value: 905,
      recalculated: false,
    });
  });
  it("캐시값이 1% 이상 차이 → 재계산값 채택", () => {
    // 재계산 900, 캐시 950 (5.6% 차이) → 재계산 채택
    expect(resolveRevenue(950, 10, 100, 0.1)).toEqual({
      value: 900,
      recalculated: true,
    });
  });
  it("재계산값이 0이고 캐시가 0이 아니면 재계산 채택", () => {
    expect(resolveRevenue(10, 0, 100, 0.1)).toEqual({
      value: 0,
      recalculated: true,
    });
  });
});

describe("resolveProfit — profit = revenue - cogs (1% 규칙)", () => {
  it("캐시값 없음 → 재계산", () => {
    expect(resolveProfit(null, 900, 300)).toEqual({
      value: 600,
      recalculated: true,
    });
  });
  it("1% 미만 차이 → 캐시 유지", () => {
    expect(resolveProfit(601, 900, 300)).toEqual({
      value: 601,
      recalculated: false,
    });
  });
  it("1% 이상 차이 → 재계산", () => {
    expect(resolveProfit(700, 900, 300)).toEqual({
      value: 600,
      recalculated: true,
    });
  });
});

describe("round2", () => {
  it("일반 반올림", () => {
    expect(round2(1.005)).toBe(1.01); // 부동소수점 함정 방어
    expect(round2(94.594734)).toBe(94.59);
    expect(round2(-50.505)).toBe(-50.51);
  });
});
