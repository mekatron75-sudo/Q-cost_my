/**
 * tests/agg-dashboard.test.ts
 * 역할: Phase 6 집계(lib/calc/agg) 실측 검증 — 픽스처 파싱→집계가 엑셀 DASHBOARD·월별추이 셀과 소수점 일치
 * 연결: lib/excel(parseWorkbook) → lib/calc/agg(buildDashboard·buildTrend·buildPaf·buildDept) / DASHBOARD 골든
 * ✅할것: 금월·누적·비율·목표금액·부서별·KPI·추이를 엑셀 셀값과 대조(DoD)
 * ⛔말것: 집계 로직 복제 금지(agg 함수 결과와 대조)
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseWorkbook, type ParsedCostEntry } from "@/lib/excel";
import { buildDashboard, buildPaf, type AggEntry } from "@/lib/calc/agg";

const DATA_DIR = path.resolve(__dirname, "../data");
const xlsx = fs.existsSync(DATA_DIR)
  ? fs.readdirSync(DATA_DIR).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"))
  : undefined;

const DEPTS = ["품질", "생산", "개발", "물류", "구매", "영업"];
const TARGET = { targetSales: 19110000, ratios: { ratioA: 0.003, ratioP: 0.0045, ratioIF: 0.0005, ratioEF: 0.002 } };

const asAgg = (e: ParsedCostEntry): AggEntry => ({
  category: e.category, yearMonth: e.yearMonth, deptName: e.deptName,
  hours: e.hours, headcount: e.headcount, rate: e.rate,
  materialCost: e.materialCost, outsourceCost: e.outsourceCost, travelCost: e.travelCost,
  feeCost: e.feeCost, disposalCost: e.disposalCost, etcCost: e.etcCost,
});

const d = xlsx ? describe : describe.skip;

d(`agg → DASHBOARD 실측 [${xlsx ?? "skip"}]`, () => {
  const buf = xlsx ? fs.readFileSync(path.join(DATA_DIR, xlsx)) : new Uint8Array();
  const entries = parseWorkbook(buf).entries.map(asAgg);
  const dash = buildDashboard(entries, "2026-06", DEPTS, TARGET);

  it("금월(2026-06) = C7:D11: P 9400(98.0188%)·EF 190(1.9812%)·총 9590", () => {
    expect(dash.month.total).toBeCloseTo(9590, 2);
    expect(dash.month.P).toBeCloseTo(9400, 2);
    expect(dash.month.EF).toBeCloseTo(190, 2);
    expect(dash.month.ratio.P).toBeCloseTo(98.01876955, 5);
    expect(dash.month.ratio.EF).toBeCloseTo(1.98123045, 5);
  });

  it("누적 = E7:F11: A3187.105/P11491.179/IF2219.551/EF9338.6/총26236.435 + 비율", () => {
    expect(dash.cumulative.A).toBeCloseTo(3187.105, 3);
    expect(dash.cumulative.P).toBeCloseTo(11491.179, 3);
    expect(dash.cumulative.IF).toBeCloseTo(2219.551, 3);
    expect(dash.cumulative.EF).toBeCloseTo(9338.6, 3);
    expect(dash.cumulative.total).toBeCloseTo(26236.435, 3);
    expect(dash.cumulative.ratio.A).toBeCloseTo(12.14762981, 5);
    expect(dash.cumulative.ratio.P).toBeCloseTo(43.79855342, 5);
    expect(dash.cumulative.ratio.IF).toBeCloseTo(8.45980409, 5);
    expect(dash.cumulative.ratio.EF).toBeCloseTo(35.59401268, 5);
  });

  it("목표 = G7:H11: 금액 57330/85995/9555/38220/191100, 비율% 0.3/0.45/0.05/0.2/1", () => {
    expect(dash.target.amounts.A).toBeCloseTo(57330, 2);
    expect(dash.target.amounts.P).toBeCloseTo(85995, 2);
    expect(dash.target.amounts.IF).toBeCloseTo(9555, 2);
    expect(dash.target.amounts.EF).toBeCloseTo(38220, 2);
    expect(dash.target.amounts.total).toBeCloseTo(191100, 2);
    expect(dash.target.ratioPct.total).toBeCloseTo(1, 9);
  });

  it("금월 부서별 = 2번 표: 품질 P9400, 물류 EF190, 나머지 0", () => {
    const q = dash.byDept.find((x) => x.dept === "품질");
    const l = dash.byDept.find((x) => x.dept === "물류");
    expect(q?.P).toBeCloseTo(9400, 2);
    expect(q?.total).toBeCloseTo(9400, 2);
    expect(l?.EF).toBeCloseTo(190, 2);
    expect(l?.total).toBeCloseTo(190, 2);
    expect(dash.byDept).toHaveLength(6);
    expect(dash.byDept.reduce((a, x) => a + x.total, 0)).toBeCloseTo(9590, 2);
  });

  it("KPI = C27:C29: 실패 0.0604822%·총 0.1372917%·달성률 100", () => {
    expect(dash.kpi.failureRatio).toBeCloseTo(0.06048221350, 8);
    expect(dash.kpi.totalRatio).toBeCloseTo(0.13729165358, 8);
    expect(dash.kpi.achievement).toBe(100);
  });

  it("추이 = 월별추이 G4:G9: [5831.205,1926.433,3778.697,3745.1,1365,9590]", () => {
    const g = [5831.205, 1926.433, 3778.697, 3745.1, 1365, 9590];
    for (let i = 0; i < 6; i++) expect(dash.trend[i].total, `월 ${i + 1}`).toBeCloseTo(g[i], 2);
    // C4:F4 (2026-01) 분류 분해도 대조
    expect(dash.trend[0].A).toBeCloseTo(358.172, 3);
    expect(dash.trend[0].P).toBeCloseTo(515.078, 3);
    expect(dash.trend[0].IF).toBeCloseTo(1585.955, 3);
    expect(dash.trend[0].EF).toBeCloseTo(3372, 3);
  });

  it("PAF 구조: 적합(A+P) vs 실패(IF+EF) 누적 = 14678.284 / 11558.151", () => {
    const paf = buildPaf(entries, 2026);
    // A+P = 3187.105+11491.179 = 14678.284 / IF+EF = 2219.551+9338.6 = 11558.151
    expect(paf.summary.conformance).toBeCloseTo(14678.284, 2);
    expect(paf.summary.failure).toBeCloseTo(11558.151, 2);
    expect(paf.summary.total).toBeCloseTo(26236.435, 2);
  });
});
