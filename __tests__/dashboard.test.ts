/**
 * __tests__/dashboard.test.ts
 * 역할: F2 대시보드 집계 통합 테스트 — KPI/월별/지역/분류/TOP/채널/담당자/버블 + 필터
 * 연결: lib/agg.ts, lib/importer.ts / 테스트 DB(kpi_board_test)
 * ✅할것: 집계는 항상 DB에서(getDashboard) — 기대값은 합성 데이터로 수계산
 * ⛔말것: 클라이언트 재집계 검증 금지(서버 집계만이 SSoT)
 * 최근변경: 2026-07-11 최초 작성
 */
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import { runImport } from "@/lib/importer";
import { getDashboard } from "@/lib/agg";
import { buildAutoMapping, parseWorkbook } from "@/lib/excel";
import {
  COMPANY_ID, ROWS_A, SUM_REVENUE_A, SUM_PROFIT_A, TEST_HEADERS,
  buildTestXlsx, expectedRevenue, expectedProfit, resetDb,
  hasRealData, SS_2021, SS_2022,
} from "./helpers";

describe("F2 대시보드 집계 — 합성 데이터", () => {
  beforeAll(async () => {
    await resetDb();
    await runImport(
      COMPANY_ID, "test-a.xlsx", buildTestXlsx(ROWS_A), buildAutoMapping(TEST_HEADERS)
    );
  });

  it("KPI 전체(year=all): count/rev/op", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    expect(d.count).toBe(5);
    expect(d.rev).toBeCloseTo(SUM_REVENUE_A, 2);
    expect(d.op).toBeCloseTo(SUM_PROFIT_A, 2);
  });

  it("연도 필터: 2021은 3건, 2022는 2건", async () => {
    const d21 = await getDashboard(COMPANY_ID, { year: 2021 });
    expect(d21.count).toBe(3);
    const d22 = await getDashboard(COMPANY_ID, { year: 2022 });
    expect(d22.count).toBe(2);
    expect(d21.rev + d22.rev).toBeCloseTo(SUM_REVENUE_A, 2);
  });

  it("monthly: 12칸, 해당 월에 [매출,이익] 배치", async () => {
    const d21 = await getDashboard(COMPANY_ID, { year: 2021 });
    expect(d21.monthly).toHaveLength(12);
    // 2021-01: T-001만
    expect(d21.monthly[0][0]).toBeCloseTo(expectedRevenue(ROWS_A[0]), 2);
    expect(d21.monthly[0][1]).toBeCloseTo(expectedProfit(ROWS_A[0]), 2);
    // 2021-03~11: 0
    expect(d21.monthly[5]).toEqual([0, 0]);
  });

  it("region 매출 합계", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    const asia = expectedRevenue(ROWS_A[0]) + expectedRevenue(ROWS_A[1]);
    expect(d.region["아시아"]).toBeCloseTo(asia, 2);
    expect(Object.keys(d.region).sort()).toEqual(["북미", "아시아", "유럽"]);
  });

  it("category + top 제품 순위(매출 내림차순)", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    const phones =
      expectedRevenue(ROWS_A[0]) + expectedRevenue(ROWS_A[2]) + expectedRevenue(ROWS_A[4]);
    expect(d.category["스마트폰"]).toBeCloseTo(phones, 2);
    expect(d.top.length).toBeLessThanOrEqual(8);
    const revs = d.top.map(([, r]) => r);
    expect(revs).toEqual([...revs].sort((a, b) => b - a));
  });

  it("channel × 고객유형 영업이익 누적", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    expect(d.channel["온라인몰"]["개인"]).toBeCloseTo(expectedProfit(ROWS_A[0]), 2);
    expect(d.channel["오프라인 매장"]["기업"]).toBeCloseTo(expectedProfit(ROWS_A[1]), 2);
  });

  it("reps TOP10 [이름,매출,이익] + bubble [이름,평균할인%,이익률%,매출]", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    const kimRev = expectedRevenue(ROWS_A[0]) + expectedRevenue(ROWS_A[2]);
    const kim = d.reps.find(([name]) => name === "Kim");
    expect(kim?.[1]).toBeCloseTo(kimRev, 2);

    const kimBubble = d.bubble.find(([name]) => name === "Kim");
    // Kim 평균 할인율 = (0.1 + 0.054)/2 = 7.7%
    expect(kimBubble?.[1]).toBeCloseTo(7.7, 1);
    expect(kimBubble?.[3]).toBeCloseTo(kimRev, 2);
  });

  it("복합 필터(region+category) 합계 ≤ 전체", async () => {
    const d = await getDashboard(COMPANY_ID, { region: "유럽", category: "스마트폰" });
    const expected = expectedRevenue(ROWS_A[2]) + expectedRevenue(ROWS_A[4]);
    expect(d.rev).toBeCloseTo(expected, 2);
    expect(d.rev).toBeLessThanOrEqual(SUM_REVENUE_A);
  });

  it("결과 0건 필터 → count:0, 빈 구조 응답", async () => {
    const d = await getDashboard(COMPANY_ID, { region: "남극" });
    expect(d.count).toBe(0);
    expect(d.rev).toBe(0);
    expect(d.monthly).toHaveLength(12);
    expect(d.top).toEqual([]);
  });
});

describe.skipIf(!hasRealData())("F2 대시보드 — 실측치 검증", () => {
  beforeAll(async () => {
    await resetDb();
    for (const p of [SS_2021, SS_2022]) {
      const buf = fs.readFileSync(p);
      await runImport(COMPANY_ID, p, buf, buildAutoMapping(parseWorkbook(buf).headers));
    }
  });

  it("전체: 1,033건 / $4,268,483 / $1,037,201 / 이익률 24.3%", async () => {
    const d = await getDashboard(COMPANY_ID, {});
    expect(d.count).toBe(1033);
    expect(Math.round(d.rev)).toBeGreaterThanOrEqual(4268482);
    expect(Math.round(d.rev)).toBeLessThanOrEqual(4268484);
    expect(Math.round(d.op)).toBeGreaterThanOrEqual(1037200);
    expect(Math.round(d.op)).toBeLessThanOrEqual(1037202);
    expect((d.op / d.rev) * 100).toBeCloseTo(24.3, 1);
  });

  it("연도 분리: 2021=499건 / 2022=534건", async () => {
    expect((await getDashboard(COMPANY_ID, { year: 2021 })).count).toBe(499);
    expect((await getDashboard(COMPANY_ID, { year: 2022 })).count).toBe(534);
  });
});
