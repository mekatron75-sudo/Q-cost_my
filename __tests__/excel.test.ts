/**
 * __tests__/excel.test.ts
 * 역할: F1 엑셀 파싱 — 수식 캐시값·날짜(serial/문자열)·할인율 정규화·자동매핑 단위 테스트 (TDD)
 * 연결: lib/excel.ts, lib/fields.ts
 * ✅할것: SheetJS 실제 buffer 왕복으로 검증(문자열 흉내 금지)
 * ⛔말것: DB 접근 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  parseWorkbook,
  parseExcelDate,
  normalizeDiscountRate,
  buildAutoMapping,
} from "@/lib/excel";
import { STANDARD_FIELDS, FIELD_LABELS, REQUIRED_FIELDS } from "@/lib/fields";

function sheetToBuffer(rows: unknown[][]): Buffer {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("parseWorkbook — 헤더/행 파싱", () => {
  it("헤더와 데이터 행을 분리해 반환", () => {
    const buf = sheetToBuffer([
      ["주문ID", "제품명", "판매수량"],
      ["SO-001", "Galaxy S22", 3],
      ["SO-002", "Galaxy Z Flip4", 1],
    ]);
    const { headers, rows } = parseWorkbook(buf);
    expect(headers).toEqual(["주문ID", "제품명", "판매수량"]);
    expect(rows).toHaveLength(2);
    expect(rows[0]["주문ID"]).toBe("SO-001");
    expect(rows[1]["판매수량"]).toBe(1);
  });

  it("수식 셀은 캐시값(v)을 읽는다", () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["수량", "단가", "매출액(USD)"],
      [10, 100, 0],
    ]);
    // C2를 수식+캐시값 셀로 교체 (=A2*B2, 캐시 1000)
    ws["C2"] = { t: "n", f: "A2*B2", v: 1000 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const { rows } = parseWorkbook(buf);
    expect(rows[0]["매출액(USD)"]).toBe(1000);
  });

  it("빈 시트는 headers·rows 빈 배열", () => {
    const buf = sheetToBuffer([[]]);
    const { headers, rows } = parseWorkbook(buf);
    expect(headers).toEqual([]);
    expect(rows).toEqual([]);
  });
});

describe("parseExcelDate — serial number/문자열/Date 모두 UTC Date로", () => {
  it("엑셀 serial number (44197 = 2021-01-01)", () => {
    const d = parseExcelDate(44197);
    expect(d?.toISOString()).toBe("2021-01-01T00:00:00.000Z");
  });
  it("문자열 YYYY-MM-DD", () => {
    const d = parseExcelDate("2022-03-15");
    expect(d?.toISOString()).toBe("2022-03-15T00:00:00.000Z");
  });
  it("Date 인스턴스 → UTC 자정으로 정규화", () => {
    const d = parseExcelDate(new Date(Date.UTC(2021, 5, 30)));
    expect(d?.toISOString()).toBe("2021-06-30T00:00:00.000Z");
  });
  it("잘못된 값은 null", () => {
    expect(parseExcelDate("not-a-date")).toBeNull();
    expect(parseExcelDate(null)).toBeNull();
    expect(parseExcelDate("")).toBeNull();
  });
});

describe("normalizeDiscountRate — 0~1이면 그대로, 1 초과면 /100", () => {
  it("0.224 → 0.224", () => {
    expect(normalizeDiscountRate(0.224)).toBe(0.224);
  });
  it("22.4 → 0.224", () => {
    expect(normalizeDiscountRate(22.4)).toBe(0.224);
  });
  it("0 → 0, 1 → 1(100% 할인 경계)", () => {
    expect(normalizeDiscountRate(0)).toBe(0);
    expect(normalizeDiscountRate(1)).toBe(1);
  });
});

describe("buildAutoMapping — 컬럼명 == 표준 필드 한글명이면 자동 매핑", () => {
  it("표준 한글 헤더는 전부 자동 매핑", () => {
    const headers = Object.values(FIELD_LABELS);
    const mapping = buildAutoMapping(headers);
    for (const field of STANDARD_FIELDS) {
      expect(mapping[FIELD_LABELS[field]]).toEqual({ target: field });
    }
  });
  it("미일치 컬럼은 __extra__", () => {
    const mapping = buildAutoMapping(["주문ID", "담당부서"]);
    expect(mapping["주문ID"]).toEqual({ target: "orderId" });
    expect(mapping["담당부서"]).toEqual({ target: "__extra__" });
  });
  it("영문 필드명도 자동 매핑(orderId 등)", () => {
    const mapping = buildAutoMapping(["orderId", "quantity"]);
    expect(mapping["orderId"]).toEqual({ target: "orderId" });
    expect(mapping["quantity"]).toEqual({ target: "quantity" });
  });
});

describe("표준 필드 상수", () => {
  it("표준 필드는 15개", () => {
    expect(STANDARD_FIELDS).toHaveLength(15);
  });
  it("필수 필드 4종", () => {
    expect(REQUIRED_FIELDS).toEqual([
      "orderId",
      "orderDate",
      "quantity",
      "unitPrice",
    ]);
  });
});
