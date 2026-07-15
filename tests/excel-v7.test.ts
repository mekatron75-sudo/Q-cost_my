/**
 * tests/excel-v7.test.ts
 * 역할: v7 엑셀 파서(lib/excel.ts) 실측 검증 — 실제 픽스처를 파싱해 DASHBOARD·월별추이·매출 골든값과 대조.
 * 연결: lib/excel.ts + lib/calc/formulas.ts / 픽스처: data/*.xlsx (없으면 describe.skip)
 * ✅할것: 파서 산출 entries를 formulas로 집계해 엑셀이 계산한 값과 소수점 대조(파싱↔계산 통합 검증)
 * ⛔말것: 파싱 로직 복제 금지.
 * 최근변경: 2026-07-15 Phase 2b 최초 작성.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseWorkbook, type ParsedCostEntry } from "@/lib/excel";
import { sumByCategory, cumulativeSales, type CostLike } from "@/lib/calc/formulas";

const DATA_DIR = path.resolve(__dirname, "../data");
const xlsx = fs.existsSync(DATA_DIR)
  ? fs.readdirSync(DATA_DIR).find(
      (f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"),
    )
  : undefined;

const asCost = (e: ParsedCostEntry): CostLike => ({
  category: e.category,
  hours: e.hours, headcount: e.headcount, rate: e.rate,
  materialCost: e.materialCost, outsourceCost: e.outsourceCost, travelCost: e.travelCost,
  feeCost: e.feeCost, disposalCost: e.disposalCost, etcCost: e.etcCost,
});

const d = xlsx ? describe : describe.skip;

d(`v7 파서 실측 검증 [${xlsx ?? "픽스처 없음 — skip"}]`, () => {
  const buf = xlsx ? fs.readFileSync(path.join(DATA_DIR, xlsx)) : new Uint8Array();
  const parsed = parseWorkbook(buf);

  it("체계(참조) → 34코드, 실제 명칭 파싱", () => {
    expect(parsed.codes).toHaveLength(34);
    const a1 = parsed.codes.find((c) => c.code === "A1");
    expect(a1?.category).toBe("A");
    expect(a1?.name).toContain("감가상각");
    // 접두-분류 일관성
    expect(parsed.codes.every((c) => c.code.startsWith(c.category))).toBe(true);
  });

  it("반려(rejected) 없음 — 유효행만 파싱", () => {
    expect(parsed.rejected).toEqual([]);
  });

  it("생산_입력 8행 IF5→A10 수정 반영 — 분류·Code 모두 평가(A), 불일치 반려 0건", () => {
    // 원본 Code를 IF5→A10(신뢰성 및 기타 평가비용)으로 정정(사용자 결정). 이제 분류(평가)=Code(A10)=A.
    const mism = parsed.rejected.filter((r) => r.reason.startsWith("CATEGORY_MISMATCH"));
    expect(mism).toEqual([]);
    const row = parsed.entries.find((e) => e.sheet === "생산_입력" && e.code === "A10");
    expect(row?.category).toBe("A");
    expect(Math.round(row?.excelTotal ?? 0)).toBe(276);
  });

  it("누적 분류합 = DASHBOARD E7~E11 (A 3187.105 / P 11491.179 / IF 2219.551 / EF 9338.6 / 26236.435)", () => {
    const cum = sumByCategory(parsed.entries.map(asCost));
    expect(cum.A).toBeCloseTo(3187.105, 2);
    expect(cum.P).toBeCloseTo(11491.179, 2);
    expect(cum.IF).toBeCloseTo(2219.551, 2);
    expect(cum.EF).toBeCloseTo(9338.6, 2);
    expect(cum.total).toBeCloseTo(26236.435, 2);
  });

  it("2026-06 금월 합계 = 9,590 (P 9400 + EF 190)", () => {
    const jun = parsed.entries.filter((e) => e.yearMonth === "2026-06").map(asCost);
    const s = sumByCategory(jun);
    expect(s.P).toBeCloseTo(9400, 2);
    expect(s.EF).toBeCloseTo(190, 2);
    expect(s.total).toBeCloseTo(9590, 2);
  });

  it("월별추이 1~6월 합계 = [5831.205, 1926.433, 3778.697, 3745.1, 1365, 9590]", () => {
    const golden: Record<string, number> = {
      "2026-01": 5831.205, "2026-02": 1926.433, "2026-03": 3778.697,
      "2026-04": 3745.1, "2026-05": 1365, "2026-06": 9590,
    };
    for (const [ym, exp] of Object.entries(golden)) {
      const s = sumByCategory(parsed.entries.filter((e) => e.yearMonth === ym).map(asCost));
      expect(s.total, `월 ${ym}`).toBeCloseTo(exp, 2);
    }
  });

  it("금월 부서별 (2026-06): 품질 9400 / 물류 190 (DASHBOARD 2번 표)", () => {
    const jun = parsed.entries.filter((e) => e.yearMonth === "2026-06");
    const byDept = (name: string) =>
      sumByCategory(jun.filter((e) => e.deptName === name).map(asCost)).total;
    expect(byDept("품질")).toBeCloseTo(9400, 2);
    expect(byDept("물류")).toBeCloseTo(190, 2);
  });

  it("누적매출(6월) = 8,210,600 (매출_입력)", () => {
    expect(parsed.sales.length).toBeGreaterThanOrEqual(6);
    expect(cumulativeSales(parsed.sales, 6)).toBeCloseTo(8_210_600, 2);
  });

  it("임률_단가표 → S1~S13 + 공정별 용기단가, 실측 기준값(S6 23·S7 27·S13 0.0025)", () => {
    const g = (c: string) => parsed.rates.find((r) => r.code === c);
    expect(g("S6")?.value).toBe(23); // 기술직 임률
    expect(g("S7")?.value).toBe(27); // 관리직 임률
    expect(g("S13")?.value).toBeCloseTo(0.0025, 6); // 재고 유지율
    expect(g("S9")?.value).toBeNull(); // "右記 참조" → null
    expect(g("S6")?.group).toBe("S");
    expect(g("S10-1")?.group).toBe("CONTAINER"); // 공정별 용기단가
    expect(g("S10-1")?.value).toBeGreaterThan(0);
    // S1~S13 전부 존재
    for (let i = 1; i <= 13; i++) expect(g(`S${i}`), `S${i}`).toBeTruthy();
  });
});
