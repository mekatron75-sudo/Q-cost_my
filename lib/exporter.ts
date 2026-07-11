/**
 * lib/exporter.ts
 * 역할: F3/F4 조회 공통 — 레코드 필터 where 구성, Export 행 조회, extraKeys(커스텀 컬럼 합집합), Decimal 직렬화
 * 연결: /api/export, /api/records(route), __tests__/export.test.ts / lib/excel.ts(buildWorkbook)
 * ✅할것: Export는 반드시 DB 조회 결과로(메모리 캐시 금지), 모든 쿼리에 companyId
 * ⛔말것: 여기서 xlsx 생성 금지(excel.ts buildWorkbook 담당)
 * 최근변경: 2026-07-11 최초 작성
 */
import { Prisma, type SalesRecord } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ExportRow } from "@/lib/excel";

export interface RecordFilters {
  year?: number;
  region?: string;
  category?: string;
  search?: string;
}

export function buildRecordWhere(
  companyId: number,
  f: RecordFilters
): Prisma.SalesRecordWhereInput {
  return {
    companyId,
    ...(f.year !== undefined
      ? {
          orderDate: {
            gte: new Date(Date.UTC(f.year, 0, 1)),
            lt: new Date(Date.UTC(f.year + 1, 0, 1)),
          },
        }
      : {}),
    ...(f.region ? { region: f.region } : {}),
    ...(f.category ? { category: f.category } : {}),
    ...(f.search
      ? {
          OR: [
            { productName: { contains: f.search, mode: "insensitive" as const } },
            { salesRep: { contains: f.search, mode: "insensitive" as const } },
            { country: { contains: f.search, mode: "insensitive" as const } },
            { orderId: { contains: f.search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}

/** JSON 응답용 직렬화: Decimal → number, Date → YYYY-MM-DD */
export function serializeRecord(r: SalesRecord) {
  return {
    ...r,
    orderDate: r.orderDate.toISOString().slice(0, 10),
    unitPrice: Number(r.unitPrice),
    discountRate: Number(r.discountRate),
    revenue: Number(r.revenue),
    cogs: Number(r.cogs),
    profit: Number(r.profit),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** 회사 전체 extraFields 키 합집합 (데이터 테이블 동적 컬럼·Export 컬럼 복원용) */
export async function getExtraKeys(companyId: number): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ key: string }[]>`
    SELECT DISTINCT jsonb_object_keys("extraFields") AS key
    FROM "SalesRecord"
    WHERE "companyId" = ${companyId} AND jsonb_typeof("extraFields") = 'object'
    ORDER BY 1`;
  return rows.map((r) => r.key);
}

/** Export용 전체 행 조회(필터 반영, 주문일자 오름차순) */
export async function fetchExportRows(
  companyId: number,
  f: RecordFilters
): Promise<{ rows: ExportRow[]; extraKeys: string[] }> {
  const records = await prisma.salesRecord.findMany({
    where: buildRecordWhere(companyId, f),
    orderBy: [{ orderDate: "asc" }, { id: "asc" }],
  });
  const extraKeys = await getExtraKeys(companyId);
  const rows: ExportRow[] = records.map((r) => ({
    orderId: r.orderId,
    orderDate: r.orderDate,
    region: r.region,
    country: r.country,
    category: r.category,
    productName: r.productName,
    channel: r.channel,
    customerType: r.customerType,
    salesRep: r.salesRep,
    quantity: r.quantity,
    unitPrice: Number(r.unitPrice),
    discountRate: Number(r.discountRate),
    revenue: Number(r.revenue),
    cogs: Number(r.cogs),
    profit: Number(r.profit),
    extraFields: (r.extraFields as Record<string, unknown> | null) ?? null,
  }));
  return { rows, extraKeys };
}
