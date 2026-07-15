/**
 * tests/sales-target-unit.test.ts
 * 역할: Phase 5a 순수 로직 — 매출 12개월 누적·전월대비(계산), 목표 환산금액·비율합 경고, zod 검증
 * 연결: lib/serialize/sales · lib/calc/formulas(targetAmounts) · lib/zod/sales·target
 * ✅할것: 누적 8,210,600(6월)·전월대비 계산·비율합 경고 실검증
 * ⛔말것: 계산 로직 복제 금지
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { describe, it, expect } from "vitest";
import { buildSalesYear } from "@/lib/serialize/sales";
import { targetAmounts, targetTotalRatioPct } from "@/lib/calc/formulas";
import { SalesPut } from "@/lib/zod/sales";
import { TargetPut } from "@/lib/zod/target";

describe("buildSalesYear", () => {
  it("12개월 보장 + 누적(6월)=8,210,600 + 없는달 0", () => {
    const rows = buildSalesYear([
      { month: 1, amount: 4550000 },
      { month: 3, amount: 3640000 },
      { month: 6, amount: 20600 },
    ]);
    expect(rows).toHaveLength(12);
    expect(rows[0].amount).toBe(4550000);
    expect(rows[1].amount).toBe(0); // 2월 없음 → 0
    expect(rows[5].cumulative).toBe(8210600); // 6월 누적
    expect(rows[11].cumulative).toBe(8210600); // 연말까지 동일
  });

  it("전월대비: 1월/전월0 → null, 4550000→0 이면 -100%", () => {
    const rows = buildSalesYear([{ month: 1, amount: 4550000 }, { month: 2, amount: 0 }]);
    expect(rows[0].momPercent).toBeNull();
    expect(rows[1].momPercent).toBeCloseTo(-100, 6);
  });
});

describe("목표 환산금액·비율합", () => {
  it("targetAmounts = 목표매출 × 비율, 합=1%면 경고 아님", () => {
    const r = { ratioA: 0.003, ratioP: 0.0045, ratioIF: 0.0005, ratioEF: 0.002 };
    const amt = targetAmounts(19110000, r);
    expect(amt.A).toBeCloseTo(19110000 * 0.003, 3);
    expect(amt.total).toBeCloseTo(19110000 * 0.01, 3);
    expect(targetTotalRatioPct(r)).toBeCloseTo(1, 9); // 1%
  });
  it("비율합 0.9% → 1%와 다름(경고 대상)", () => {
    const r = { ratioA: 0.003, ratioP: 0.003, ratioIF: 0.0005, ratioEF: 0.0025 };
    expect(targetTotalRatioPct(r)).toBeCloseTo(0.9, 9);
  });
});

describe("zod 검증", () => {
  it("SalesPut: 월 중복 반려", () => {
    expect(() =>
      SalesPut.parse({ plantId: "p", year: 2026, months: [{ month: 1, amount: 1 }, { month: 1, amount: 2 }] }),
    ).toThrow();
  });
  it("SalesPut: 음수 금액 반려", () => {
    expect(() => SalesPut.parse({ plantId: "p", year: 2026, months: [{ month: 1, amount: -1 }] })).toThrow();
  });
  it("TargetPut: 비율>1 반려, 계산필드(amounts) 차단", () => {
    expect(() => TargetPut.parse({ plantId: "p", year: 2026, targetSales: 1, ratioA: 2, ratioP: 0, ratioIF: 0, ratioEF: 0 })).toThrow();
    expect(() => TargetPut.parse({ plantId: "p", year: 2026, targetSales: 1, ratioA: 0, ratioP: 0, ratioIF: 0, ratioEF: 0, amounts: {} })).toThrow();
  });
});
