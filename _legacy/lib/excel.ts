/**
 * lib/excel.ts
 * 역할: SheetJS 파싱/생성 유틸 — 수식 캐시값 읽기, 날짜(serial/문자열) 파싱, 할인율 정규화, 자동매핑, Export 워크북 생성
 * 연결: /api/import(서버 파싱), /api/export(xlsx 생성), MappingModal(클라 미리보기), __tests__/excel.test.ts
 * ✅할것: 파싱은 항상 buffer 기반, 수식 셀은 캐시값(v) 우선(재계산은 lib/calc.ts 담당)
 * ⛔말것: revenue/profit 계산 로직 두지 말 것(calc.ts 단일 소스)
 * 최근변경: 2026-07-11 최초 작성
 */
import * as XLSX from "xlsx";
import {
  STANDARD_FIELDS,
  FIELD_LABELS,
  type ColumnMapping,
  type StandardField,
} from "@/lib/fields";

export interface ParsedSheet {
  sheetName: string;
  headers: string[];
  /** 각 행 = { 원본컬럼명: 셀값 }. 수식 셀은 캐시값(v)이 이미 반영됨 */
  rows: Record<string, unknown>[];
}

/** 엑셀 buffer → 첫 시트의 헤더+데이터 행. SheetJS sheet_to_json은 수식 셀의 캐시값(v)을 반환 */
export function parseWorkbook(buf: Buffer | ArrayBuffer): ParsedSheet {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: false });
  const sheetName = wb.SheetNames[0] ?? "";
  const ws = sheetName ? wb.Sheets[sheetName] : undefined;
  if (!ws || !ws["!ref"]) return { sheetName, headers: [], rows: [] };

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: null,
    blankrows: false,
  });
  if (aoa.length === 0) return { sheetName, headers: [], rows: [] };

  const headers = (aoa[0] ?? [])
    .map((h) => (h == null ? "" : String(h).trim()))
    .filter((h) => h !== "");
  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < aoa.length; i++) {
    const arr = aoa[i] ?? [];
    if (arr.every((v) => v == null || v === "")) continue;
    const row: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      row[h] = arr[idx] ?? null;
    });
    rows.push(row);
  }
  return { sheetName, headers, rows };
}

/** 엑셀 epoch(1899-12-30) 기준 serial number → UTC Date */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;

/** 엑셀 serial number·'YYYY-MM-DD' 문자열·Date 모두 UTC 자정 Date로. 실패 시 null */
export function parseExcelDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return new Date(
      Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate())
    );
  }
  if (typeof v === "number" && Number.isFinite(v)) {
    if (v <= 0 || v > 2958465) return null; // 엑셀 유효 범위(~9999-12-31)
    return new Date(EXCEL_EPOCH_MS + Math.round(v) * DAY_MS);
  }
  if (typeof v === "string") {
    const m = v.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    if (!m) return null;
    const [, y, mo, d] = m;
    const date = new Date(Date.UTC(+y, +mo - 1, +d));
    // 2021-02-31 같은 오버플로 방지
    if (date.getUTCMonth() !== +mo - 1 || date.getUTCDate() !== +d) return null;
    return date;
  }
  return null;
}

/** 할인율 정규화: 0~1이면 그대로, 1 초과(22.4 형태)면 /100. DB Decimal(6,4)에 맞춰 4자리 반올림 */
export function normalizeDiscountRate(v: number): number {
  if (v <= 1) return v;
  const shifted = Number(`${v / 100}e4`);
  return Number(`${Math.round(shifted)}e-4`);
}

/** 컬럼명이 표준 한글명 또는 영문 필드명과 일치하면 자동 매핑, 나머지는 __extra__ */
export function buildAutoMapping(headers: string[]): ColumnMapping {
  const labelToField = new Map<string, StandardField>();
  for (const f of STANDARD_FIELDS) {
    labelToField.set(FIELD_LABELS[f], f);
    labelToField.set(f, f); // 영문 필드명 그대로도 허용
  }
  const mapping: ColumnMapping = {};
  for (const h of headers) {
    const field = labelToField.get(h.trim());
    mapping[h] = { target: field ?? "__extra__" };
  }
  return mapping;
}

export interface ExportRow {
  orderId: string;
  orderDate: Date;
  region: string;
  country: string;
  category: string;
  productName: string;
  channel: string;
  customerType: string;
  salesRep: string;
  quantity: number;
  unitPrice: number;
  discountRate: number;
  revenue: number;
  cogs: number;
  profit: number;
  extraFields?: Record<string, unknown> | null;
}

/** DB 조회 결과 → xlsx buffer. 컬럼 = 표준 15(한글명) + extraKeys(원본명 복원), 숫자는 숫자 셀, 날짜는 YYYY-MM-DD */
export function buildWorkbook(rows: ExportRow[], extraKeys: string[]): Buffer {
  const headers = [
    ...STANDARD_FIELDS.map((f) => FIELD_LABELS[f]),
    ...extraKeys,
  ];
  const aoa: unknown[][] = [headers];
  for (const r of rows) {
    aoa.push([
      r.orderId,
      r.orderDate.toISOString().slice(0, 10),
      r.region,
      r.country,
      r.category,
      r.productName,
      r.channel,
      r.customerType,
      r.salesRep,
      r.quantity,
      r.unitPrice,
      r.discountRate,
      r.revenue,
      r.cogs,
      r.profit,
      ...extraKeys.map((k) => r.extraFields?.[k] ?? null),
    ]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "영업매출");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
