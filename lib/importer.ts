/**
 * lib/importer.ts
 * 역할: F1 Import 서버 처리 — 파싱→행 검증(DB구성.md §5)→upsert(companyId,orderId) 500행 배치→ImportLog
 * 연결: /api/import(route), __tests__/import.test.ts / lib/excel.ts·calc.ts·fields.ts·prisma.ts
 * ✅할것: 개별 행 실패는 skip+failDetail(전체 롤백 아님), 재Import는 updated로 집계(멱등)
 * ⛔말것: revenue/profit 직접 계산 금지(calc.ts 경유), 필수 매핑 없이 진행 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseWorkbook, parseExcelDate, normalizeDiscountRate } from "@/lib/excel";
import { resolveRevenue, resolveProfit } from "@/lib/calc";
import {
  REQUIRED_FIELDS,
  FIELD_LABELS,
  type ColumnMapping,
  type StandardField,
} from "@/lib/fields";

export class ImportError extends Error {
  constructor(public code: "VALIDATION" | "FILE_TOO_LARGE", message: string) {
    super(message);
    this.name = "ImportError";
  }
}

export interface FailDetail {
  row: number; // 엑셀 행 번호(헤더=1행 기준)
  reason: string;
}

export interface ImportResult {
  logId: number;
  totalRows: number;
  inserted: number;
  updated: number;
  failed: number;
  failDetail: FailDetail[];
}

interface PreparedRecord {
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
  extraFields: Record<string, unknown> | null;
}

const BATCH_SIZE = 500;

function asNumber(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** 한 행을 표준 레코드로 변환. 실패 시 사유 문자열 반환 */
function prepareRow(
  raw: Record<string, unknown>,
  fieldCols: Map<StandardField, string>,
  extraCols: string[]
): PreparedRecord | string {
  const get = (f: StandardField): unknown => {
    const col = fieldCols.get(f);
    return col === undefined ? null : raw[col];
  };
  const text = (f: StandardField): string => {
    const v = get(f);
    return v == null ? "" : String(v).trim();
  };

  const orderId = text("orderId");
  if (!orderId) return `${FIELD_LABELS.orderId} 누락`;

  const orderDate = parseExcelDate(get("orderDate"));
  if (!orderDate) return `${FIELD_LABELS.orderDate} 형식 오류`;

  const quantity = asNumber(get("quantity"));
  if (quantity == null || quantity < 0 || !Number.isInteger(quantity))
    return `${FIELD_LABELS.quantity} 형식 오류(정수 ≥ 0)`;

  const unitPrice = asNumber(get("unitPrice"));
  if (unitPrice == null || unitPrice < 0)
    return `${FIELD_LABELS.unitPrice} 형식 오류(숫자 ≥ 0)`;

  const cogsRaw = asNumber(get("cogs"));
  const cogs = cogsRaw ?? 0;
  if (cogs < 0) return `${FIELD_LABELS.cogs} 형식 오류(숫자 ≥ 0)`;

  const discRaw = asNumber(get("discountRate"));
  const discountRate = normalizeDiscountRate(discRaw ?? 0);
  if (discountRate < 0 || discountRate > 1)
    return `${FIELD_LABELS.discountRate} 범위 오류(0~1)`;

  // ★수식 셀 방어: 캐시값 검증 → 1% 이상 차이·캐시 없음이면 서버 재계산값
  const rev = resolveRevenue(asNumber(get("revenue")), quantity, unitPrice, discountRate);
  const prof = resolveProfit(asNumber(get("profit")), rev.value, cogs);

  let extraFields: Record<string, unknown> | null = null;
  for (const col of extraCols) {
    const v = raw[col];
    if (v == null || v === "") continue;
    (extraFields ??= {})[col] = v;
  }

  return {
    orderId,
    orderDate,
    region: text("region"),
    country: text("country"),
    category: text("category"),
    productName: text("productName"),
    channel: text("channel"),
    customerType: text("customerType"),
    salesRep: text("salesRep"),
    quantity,
    unitPrice,
    discountRate,
    revenue: rev.value,
    cogs,
    profit: prof.value,
    extraFields,
  };
}

/** 엑셀 buffer + 매핑 → 검증·upsert·ImportLog. 개별 행 실패는 건너뛰고 계속 */
export async function runImport(
  companyId: number,
  fileName: string,
  buf: Buffer | ArrayBuffer,
  mapping: ColumnMapping
): Promise<ImportResult> {
  const { rows } = parseWorkbook(buf);
  if (rows.length === 0) throw new ImportError("VALIDATION", "빈 파일 또는 빈 시트입니다.");

  // 매핑 역인덱스: 표준필드 → 엑셀 컬럼명 / __extra__ 컬럼 목록
  const fieldCols = new Map<StandardField, string>();
  const extraCols: string[] = [];
  for (const [col, { target }] of Object.entries(mapping)) {
    if (target === "__skip__") continue;
    if (target === "__extra__") extraCols.push(col);
    else fieldCols.set(target, col);
  }
  const missing = REQUIRED_FIELDS.filter((f) => !fieldCols.has(f));
  if (missing.length > 0)
    throw new ImportError(
      "VALIDATION",
      `필수 매핑 누락: ${missing.map((f) => FIELD_LABELS[f]).join(", ")}`
    );

  const prepared: PreparedRecord[] = [];
  const failDetail: FailDetail[] = [];
  rows.forEach((raw, i) => {
    const r = prepareRow(raw, fieldCols, extraCols);
    if (typeof r === "string") failDetail.push({ row: i + 2, reason: r });
    else prepared.push(r);
  });

  // 신규/갱신 판정: 기존 orderId 집합 + 파일 내 중복
  const orderIds = prepared.map((r) => r.orderId);
  const existing = await prisma.salesRecord.findMany({
    where: { companyId, orderId: { in: orderIds } },
    select: { orderId: true },
  });
  const known = new Set(existing.map((e) => e.orderId));
  let inserted = 0;
  let updated = 0;
  for (const r of prepared) {
    if (known.has(r.orderId)) updated++;
    else {
      inserted++;
      known.add(r.orderId);
    }
  }

  const log = await prisma.importLog.create({
    data: {
      companyId,
      fileName,
      totalRows: rows.length,
      inserted: 0,
      updated: 0,
      failed: 0,
    },
  });

  for (let i = 0; i < prepared.length; i += BATCH_SIZE) {
    const batch = prepared.slice(i, i + BATCH_SIZE);
    await prisma.$transaction(
      batch.map((r) => {
        const data = {
          ...r,
          extraFields:
            r.extraFields === null
              ? Prisma.JsonNull
              : (r.extraFields as Prisma.InputJsonValue),
          importLogId: log.id,
        };
        return prisma.salesRecord.upsert({
          where: { companyId_orderId: { companyId, orderId: r.orderId } },
          update: data,
          create: { companyId, ...data },
        });
      })
    );
  }

  await prisma.importLog.update({
    where: { id: log.id },
    data: {
      inserted,
      updated,
      failed: failDetail.length,
      failDetail:
        failDetail.length > 0
          ? (failDetail as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
    },
  });

  return {
    logId: log.id,
    totalRows: rows.length,
    inserted,
    updated,
    failed: failDetail.length,
    failDetail,
  };
}
