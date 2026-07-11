/**
 * components/table/recordColumns.tsx
 * 역할: SalesRecord 표준 15컬럼 + extraKeys 동적 컬럼 정의·셀 포맷(공용) — 화면1 미리보기·화면2 공유
 * 연결: DataTable(columns/renderCell), lib/fields.ts(FIELD_LABELS SSoT)
 * ✅할것: 컬럼 순서 = STANDARD_FIELDS 순서, 커스텀 컬럼은 extra:true(✱ 표시)
 * ⛔말것: 컬럼명·필드 목록 재정의 금지(fields.ts import)
 * 최근변경: 2026-07-11 최초 작성
 */
import { STANDARD_FIELDS, FIELD_LABELS, type StandardField } from "@/lib/fields";
import type { DataColumn } from "@/components/table/DataTable";

const NUMERIC: Set<StandardField> = new Set([
  "quantity", "unitPrice", "discountRate", "revenue", "cogs", "profit",
]);

const WIDTHS: Partial<Record<StandardField, number>> = {
  orderId: 90,
  orderDate: 86,
  region: 70,
  country: 70,
  category: 84,
  productName: 150,
  channel: 96,
  customerType: 78,
  salesRep: 100,
  quantity: 64,
  unitPrice: 84,
  discountRate: 64,
  revenue: 96,
  cogs: 92,
  profit: 96,
};

export function buildRecordColumns(extraKeys: string[]): DataColumn[] {
  return [
    ...STANDARD_FIELDS.map((f) => ({
      key: f,
      label: FIELD_LABELS[f],
      numeric: NUMERIC.has(f),
      width: WIDTHS[f],
    })),
    ...extraKeys.map((k) => ({ key: k, label: k, extra: true, width: 96 })),
  ];
}

const MONEY_FIELDS = new Set(["unitPrice", "revenue", "cogs", "profit"]);

/** 표준 셀 포맷: 금액 콤마·할인율 %·수량 콤마 (DataTable renderCell용) */
export function formatRecordCell(
  row: Record<string, unknown>,
  col: DataColumn
): string | undefined {
  if (col.extra) return undefined;
  const v = row[col.key];
  if (v == null) return undefined;
  if (MONEY_FIELDS.has(col.key))
    return Number(v).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  if (col.key === "discountRate") return (Number(v) * 100).toFixed(1) + "%";
  if (col.key === "quantity") return Number(v).toLocaleString("en-US");
  return undefined;
}
