/**
 * tests/formulas.test.ts
 * 역할: 계산 엔진(lib/calc/formulas.ts) 단위 검증 — v7 엑셀 DASHBOARD 실측 골든값 대조(TDD).
 * 연결: lib/calc/formulas.ts / 근거: data v7 DASHBOARD·월별추이 시트 실측(엑셀이 직접 계산한 값)
 * ✅할것: 엔진 함수를 호출해 검증. 실측 상수는 검증 기준(DB구성 §TDD 허용).
 * ⛔말것: 계산식을 테스트에 복제 금지.
 * 최근변경: 2026-07-15 Phase 2a 최초 작성.
 */
import { describe, it, expect } from "vitest";
import {
  laborCost,
  entryTotal,
  sumByCategory,
  categoryRatios,
  targetAmounts,
  targetTotalRatioPct,
  cumulativeSales,
  momPercent,
  failureRatioPct,
  totalQcostRatioPct,
  achievementPct,
  computeKpi,
  type CostLike,
  type TargetRatios,
} from "@/lib/calc/formulas";

// v7 목표 비율(DB구성 §2 · 시드) — 합 1%
const R: TargetRatios = { ratioA: 0.003, ratioP: 0.0045, ratioIF: 0.0005, ratioEF: 0.002 };
const TARGET_SALES = 19_110_000; // 천원 (DASHBOARD C26)

// 누적 분류합 (DASHBOARD E7~E11 실측)
const CUM = { A: 3187.105, P: 11491.179, IF: 2219.551, EF: 9338.6, total: 26236.435 };

describe("인건비(L)·건합계(S)", () => {
  it("laborCost = 시간×인원×임률 (품질_입력 7행: 8×1×27=216)", () => {
    expect(laborCost(8, 1, 27)).toBe(216);
  });
  it("laborCost = 0 when any null (품질_입력 5행: 시간/인원/임률 공란)", () => {
    expect(laborCost(null, 1, 27)).toBe(0);
    expect(laborCost(8, null, 27)).toBe(0);
    expect(laborCost(8, 1, null)).toBe(0);
  });
  it("entryTotal (품질_입력 8행: 출장 189.773 + 수수료 528.66 = 718.433)", () => {
    const e: CostLike = { category: "A", travelCost: 189.773, feeCost: 528.66 };
    expect(entryTotal(e)).toBeCloseTo(718.433, 3);
  });
  it("entryTotal 인건비 포함 (7행: 216 + 외주 225.839 = 441.839)", () => {
    const e: CostLike = { category: "P", hours: 8, headcount: 1, rate: 27, outsourceCost: 225.839 };
    expect(entryTotal(e)).toBeCloseTo(441.839, 3);
  });
});

describe("분류 합계·비율 (금월 2026-06 DASHBOARD C7~D11)", () => {
  // 금월 실적: 품질 P9=9400(수수료), 물류 EF=190
  const monthEntries: CostLike[] = [
    { category: "P", feeCost: 9400 },
    { category: "EF", travelCost: 190 },
  ];
  it("금월 분류합: P=9400, EF=190, 합계=9590", () => {
    const s = sumByCategory(monthEntries);
    expect(s.P).toBeCloseTo(9400, 3);
    expect(s.EF).toBeCloseTo(190, 3);
    expect(s.total).toBeCloseTo(9590, 3);
  });
  it("금월 비율: P=98.0188%, EF=1.9812%, 합=100 (D8·D10·D11)", () => {
    const r = categoryRatios(sumByCategory(monthEntries));
    expect(r.P).toBeCloseTo(98.01876955161627, 6);
    expect(r.EF).toBeCloseTo(1.981230448383733, 6);
    expect(r.total).toBe(100);
  });
});

describe("누적 비율 (DASHBOARD F7~F11)", () => {
  it("각 분류 누적 ÷ 총누적 × 100", () => {
    const r = categoryRatios(CUM);
    expect(r.A).toBeCloseTo(12.147629813273031, 6);
    expect(r.P).toBeCloseTo(43.798553423893146, 6);
    expect(r.IF).toBeCloseTo(8.459804085425477, 6);
    expect(r.EF).toBeCloseTo(35.59401267740835, 6);
  });
});

describe("목표금액 (DASHBOARD G7~G11)", () => {
  it("targetSales × 비율 = 57330 / 85995 / 9555 / 38220 / 191100", () => {
    const t = targetAmounts(TARGET_SALES, R);
    expect(t.A).toBeCloseTo(57330, 3);
    expect(t.P).toBeCloseTo(85995, 3);
    expect(t.IF).toBeCloseTo(9555, 3);
    expect(t.EF).toBeCloseTo(38220, 3);
    expect(t.total).toBeCloseTo(191100, 3);
  });
  it("목표 총비율 = 1.00%", () => {
    expect(targetTotalRatioPct(R)).toBeCloseTo(1.0, 10);
  });
});

describe("매출 누적·전월대비 (매출_입력 시트)", () => {
  // 1월 4,550,000 / 2월 0 / 3월 3,640,000 / 4월 0 (실측)
  const sales = [
    { month: 1, amount: 4_550_000 },
    { month: 2, amount: 0 },
    { month: 3, amount: 3_640_000 },
    { month: 4, amount: 0 },
  ];
  it("누적매출(4월) = 8,190,000 (D8)", () => {
    expect(cumulativeSales(sales, 4)).toBe(8_190_000);
  });
  it("전월대비: 전월 0이면 null(표시 '-')", () => {
    expect(momPercent(3_640_000, 0)).toBeNull();
    expect(momPercent(0, 4_550_000)).toBeCloseTo(-100, 6);
  });
});

describe("KPI 3종 (DASHBOARD C27~C29 실측)", () => {
  it("매출대비 실패비용 비율 = 0.06048221350078493%", () => {
    expect(failureRatioPct(CUM.IF, CUM.EF, TARGET_SALES)).toBeCloseTo(0.06048221350078493, 10);
  });
  it("매출대비 총품질비용 비율 = 0.1372916535845107%", () => {
    expect(totalQcostRatioPct(CUM.total, TARGET_SALES)).toBeCloseTo(0.1372916535845107, 10);
  });
  it("목표 달성률 = 100 (실적비율 0.137% ≤ 목표 1%)", () => {
    expect(achievementPct(0.1372916535845107, 1.0)).toBe(100);
  });
  it("목표 달성률 = 목표÷실적×100 (실적 2% 초과 시 50)", () => {
    expect(achievementPct(2.0, 1.0)).toBeCloseTo(50, 6);
  });
  it("computeKpi 일괄 = {failure, total, achievement} 전부 실측 일치", () => {
    const k = computeKpi(CUM, TARGET_SALES, R);
    expect(k.failureRatio).toBeCloseTo(0.06048221350078493, 10);
    expect(k.totalRatio).toBeCloseTo(0.1372916535845107, 10);
    expect(k.achievement).toBe(100);
  });
});
