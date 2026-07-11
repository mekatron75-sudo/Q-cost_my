/**
 * __tests__/export.test.ts
 * 역할: F3 Export 왕복 무결성 — DB 조회→xlsx 생성→재Import 시 inserted 0/updated N/failed 0, SUM 불변
 * 연결: lib/exporter.ts(fetchExportRows), lib/excel.ts(buildWorkbook), lib/importer.ts
 * ✅할것: 숫자는 숫자 셀·날짜 YYYY-MM-DD·extraFields 원본 컬럼명 복원 검증
 * ⛔말것: 개발 DB 접근 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { runImport } from "@/lib/importer";
import { fetchExportRows } from "@/lib/exporter";
import { buildWorkbook, buildAutoMapping, parseWorkbook } from "@/lib/excel";
import {
  COMPANY_ID, ROWS_A, SUM_REVENUE_A, SUM_PROFIT_A, TEST_HEADERS,
  buildTestXlsx, resetDb,
} from "./helpers";

describe("F3 Export — 왕복 무결성", () => {
  beforeAll(async () => {
    await resetDb();
    await runImport(
      COMPANY_ID, "test-a.xlsx", buildTestXlsx(ROWS_A), buildAutoMapping(TEST_HEADERS)
    );
  });

  it("Export 컬럼 = 표준 15(한글명) + extraKeys, 날짜 YYYY-MM-DD", async () => {
    const { rows, extraKeys } = await fetchExportRows(COMPANY_ID, {});
    expect(rows).toHaveLength(5);
    expect(extraKeys).toEqual(["담당부서"]);

    const buf = buildWorkbook(rows, extraKeys);
    const parsed = parseWorkbook(buf);
    expect(parsed.headers).toEqual(TEST_HEADERS); // 원본 컬럼 구조 복원
    const t001 = parsed.rows.find((r) => r["주문ID"] === "T-001");
    expect(t001?.["주문일자"]).toBe("2021-01-15");
    expect(typeof t001?.["매출액(USD)"]).toBe("number"); // 숫자 셀(문자열 금지)
    expect(t001?.["담당부서"]).toBe("해외영업1팀");
  });

  it("필터 반영: year=2021이면 3행만", async () => {
    const { rows } = await fetchExportRows(COMPANY_ID, { year: 2021 });
    expect(rows).toHaveLength(3);
  });

  it("왕복: Export 파일 재Import → inserted 0 / updated 5 / failed 0, SUM 불변", async () => {
    const { rows, extraKeys } = await fetchExportRows(COMPANY_ID, {});
    const buf = buildWorkbook(rows, extraKeys);
    const mapping = buildAutoMapping(parseWorkbook(buf).headers);

    const res = await runImport(COMPANY_ID, "roundtrip.xlsx", buf, mapping);
    expect(res.inserted).toBe(0);
    expect(res.updated).toBe(5);
    expect(res.failed).toBe(0);

    const agg = await prisma.salesRecord.aggregate({
      where: { companyId: COMPANY_ID },
      _sum: { revenue: true, profit: true },
      _count: true,
    });
    expect(agg._count).toBe(5);
    expect(Number(agg._sum.revenue)).toBeCloseTo(SUM_REVENUE_A, 2);
    expect(Number(agg._sum.profit)).toBeCloseTo(SUM_PROFIT_A, 2);
  });
});
