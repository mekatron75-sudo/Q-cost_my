/**
 * __tests__/import.test.ts
 * 역할: F1 Import 통합 테스트 ①~⑥ (각기능별_기술문서.md) — upsert 멱등·수식 방어·extraFields·실측치
 * 연결: lib/importer.ts, lib/excel.ts, lib/calc.ts / 테스트 DB(kpi_board_test)
 * ✅할것: 실측 파일(data/SS_Y*.xlsx) 없으면 해당 블록 skip — 나머지는 합성 파일로 검증
 * ⛔말것: 개발 DB 접근 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import { prisma } from "@/lib/prisma";
import { runImport } from "@/lib/importer";
import { buildAutoMapping, parseWorkbook } from "@/lib/excel";
import {
  COMPANY_ID, ROWS_A, SUM_REVENUE_A, SUM_PROFIT_A, TEST_HEADERS,
  buildTestXlsx, expectedRevenue, resetDb, hasRealData, SS_2021, SS_2022,
} from "./helpers";

const MAPPING = buildAutoMapping(TEST_HEADERS); // 담당부서 → __extra__

describe("F1 Import — 합성 파일", () => {
  beforeAll(async () => {
    await resetDb();
  });

  it("① 신규 Import: 5행 inserted", async () => {
    const res = await runImport(COMPANY_ID, "test-a.xlsx", buildTestXlsx(ROWS_A), MAPPING);
    expect(res.totalRows).toBe(5);
    expect(res.inserted).toBe(5);
    expect(res.updated).toBe(0);
    expect(res.failed).toBe(0);
    expect(await prisma.salesRecord.count({ where: { companyId: COMPANY_ID } })).toBe(5);
  });

  it("② 같은 파일 재Import: updated 5 / inserted 0, 행 수 불변(멱등)", async () => {
    const res = await runImport(COMPANY_ID, "test-a.xlsx", buildTestXlsx(ROWS_A), MAPPING);
    expect(res.inserted).toBe(0);
    expect(res.updated).toBe(5);
    expect(await prisma.salesRecord.count({ where: { companyId: COMPANY_ID } })).toBe(5);
  });

  it("④ SUM(revenue)/SUM(profit)이 기대값과 일치", async () => {
    const agg = await prisma.salesRecord.aggregate({
      where: { companyId: COMPANY_ID },
      _sum: { revenue: true, profit: true },
    });
    expect(Number(agg._sum.revenue)).toBeCloseTo(SUM_REVENUE_A, 2);
    expect(Number(agg._sum.profit)).toBeCloseTo(SUM_PROFIT_A, 2);
  });

  it("⑤ 커스텀 컬럼(담당부서) → extraFields 원본 키 그대로", async () => {
    const rec = await prisma.salesRecord.findUnique({
      where: { companyId_orderId: { companyId: COMPANY_ID, orderId: "T-001" } },
    });
    expect(rec?.extraFields).toEqual({ 담당부서: "해외영업1팀" });
    const noDept = await prisma.salesRecord.findUnique({
      where: { companyId_orderId: { companyId: COMPANY_ID, orderId: "T-003" } },
    });
    expect((noDept?.extraFields as Record<string, unknown>)?.["담당부서"] ?? null).toBeNull();
  });

  it("⑥-1 수식 캐시값이 1% 이상 어긋나면 서버 재계산값 저장", async () => {
    const bad = [{ ...ROWS_A[0], orderId: "T-BAD", cachedRevenue: 9999 }];
    const res = await runImport(COMPANY_ID, "bad-cache.xlsx", buildTestXlsx(bad), MAPPING);
    expect(res.failed).toBe(0);
    const rec = await prisma.salesRecord.findUnique({
      where: { companyId_orderId: { companyId: COMPANY_ID, orderId: "T-BAD" } },
    });
    expect(Number(rec?.revenue)).toBeCloseTo(expectedRevenue(ROWS_A[0]), 2);
  });

  it("⑥-2 캐시값 없음(빈 셀) → 재계산값 저장", async () => {
    const noCache = [{ ...ROWS_A[1], orderId: "T-NOCACHE", cachedRevenue: null }];
    const res = await runImport(COMPANY_ID, "no-cache.xlsx", buildTestXlsx(noCache), MAPPING);
    expect(res.failed).toBe(0);
    const rec = await prisma.salesRecord.findUnique({
      where: { companyId_orderId: { companyId: COMPANY_ID, orderId: "T-NOCACHE" } },
    });
    expect(Number(rec?.revenue)).toBeCloseTo(expectedRevenue(ROWS_A[1]), 2);
    expect(Number(rec?.profit)).toBeCloseTo(expectedRevenue(ROWS_A[1]) - ROWS_A[1].cogs, 2);
  });

  it("행 검증 실패(주문일자 오류)는 skip + failDetail 기록(전체 롤백 아님)", async () => {
    const mixed = [
      { ...ROWS_A[0], orderId: "T-OK1" },
      { ...ROWS_A[1], orderId: "T-FAIL", date: "잘못된날짜" },
    ];
    const res = await runImport(COMPANY_ID, "mixed.xlsx", buildTestXlsx(mixed), MAPPING);
    expect(res.inserted).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.failDetail[0].reason).toContain("주문일자");
    const okSaved = await prisma.salesRecord.findUnique({
      where: { companyId_orderId: { companyId: COMPANY_ID, orderId: "T-OK1" } },
    });
    expect(okSaved).not.toBeNull();
  });

  it("ImportLog가 결과 요약과 함께 생성됨", async () => {
    const logs = await prisma.importLog.findMany({
      where: { companyId: COMPANY_ID, fileName: "mixed.xlsx" },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].inserted).toBe(1);
    expect(logs[0].failed).toBe(1);
  });
});

describe.skipIf(!hasRealData())("F1 Import — 실측 파일(SS_Y2021/SS_Y2022)", () => {
  beforeAll(async () => {
    await resetDb();
  });

  it("③ SS_Y2021 → inserted 499, SS_Y2022 → inserted 534, 총 1,033행", async () => {
    const buf21 = fs.readFileSync(SS_2021);
    const m21 = buildAutoMapping(parseWorkbook(buf21).headers);
    const r21 = await runImport(COMPANY_ID, "SS_Y2021.xlsx", buf21, m21);
    expect(r21.inserted).toBe(499);
    expect(r21.failed).toBe(0);

    const buf22 = fs.readFileSync(SS_2022);
    const m22 = buildAutoMapping(parseWorkbook(buf22).headers);
    const r22 = await runImport(COMPANY_ID, "SS_Y2022.xlsx", buf22, m22);
    expect(r22.inserted).toBe(534);
    expect(r22.failed).toBe(0);

    expect(await prisma.salesRecord.count({ where: { companyId: COMPANY_ID } })).toBe(1033);
  });

  it("재Import 멱등: updated 499 / inserted 0", async () => {
    const buf21 = fs.readFileSync(SS_2021);
    const m21 = buildAutoMapping(parseWorkbook(buf21).headers);
    const r = await runImport(COMPANY_ID, "SS_Y2021.xlsx", buf21, m21);
    expect(r.inserted).toBe(0);
    expect(r.updated).toBe(499);
    expect(await prisma.salesRecord.count({ where: { companyId: COMPANY_ID } })).toBe(1033);
  });

  it("실측 SUM: 총매출 $4,268,483 / 영업이익 $1,037,201 (±1)", async () => {
    const agg = await prisma.salesRecord.aggregate({
      where: { companyId: COMPANY_ID },
      _sum: { revenue: true, profit: true },
    });
    expect(Number(agg._sum.revenue)).toBeGreaterThanOrEqual(4268482);
    expect(Number(agg._sum.revenue)).toBeLessThanOrEqual(4268484);
    expect(Number(agg._sum.profit)).toBeGreaterThanOrEqual(1037200);
    expect(Number(agg._sum.profit)).toBeLessThanOrEqual(1037202);
  });
});
