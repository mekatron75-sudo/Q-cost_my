/**
 * app/api/records/route.ts
 * 역할: GET(목록·서버 페이지네이션)·POST(단건 추가)·DELETE(?ids= 다중 삭제) — API명세.md §2·3·5
 * 연결: 화면2(/records)·화면1 미리보기 ← 이 API ← SalesRecord / lib/exporter.ts(where·직렬화)
 * ✅할것: POST의 revenue/profit은 항상 서버 계산(lib/calc.ts), 정렬 컬럼 화이트리스트
 * ⛔말것: 클라이언트가 보낸 revenue/profit 신뢰 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { calcRevenue, calcProfit } from "@/lib/calc";
import { normalizeDiscountRate, parseExcelDate } from "@/lib/excel";
import {
  buildRecordWhere,
  getExtraKeys,
  serializeRecord,
} from "@/lib/exporter";
import {
  COMPANY_ID,
  apiError,
  internalError,
  parseChoiceParam,
  parseYearParam,
} from "@/lib/api";

const SORTABLE = new Set([
  "id", "orderId", "orderDate", "region", "country", "category", "productName",
  "channel", "customerType", "salesRep", "quantity", "unitPrice",
  "discountRate", "revenue", "cogs", "profit", "createdAt",
]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const limit = Math.min(500, Math.max(1, Number(sp.get("limit")) || 100));
    const sortParam = sp.get("sort") ?? "orderDate";
    const sort = SORTABLE.has(sortParam) ? sortParam : "orderDate";
    const dir = sp.get("dir") === "asc" ? "asc" : "desc";

    const where = buildRecordWhere(COMPANY_ID, {
      year: parseYearParam(sp.get("year")),
      region: parseChoiceParam(sp.get("region")),
      category: parseChoiceParam(sp.get("category")),
      search: sp.get("search")?.trim() || undefined,
    });

    const [rows, total, extraKeys] = await Promise.all([
      prisma.salesRecord.findMany({
        where,
        orderBy: [{ [sort]: dir }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.salesRecord.count({ where }),
      getExtraKeys(COMPANY_ID),
    ]);

    return NextResponse.json({
      rows: rows.map(serializeRecord),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      extraKeys,
    });
  } catch (e: unknown) {
    return internalError(e);
  }
}

const createSchema = z.object({
  orderId: z.string().trim().min(1),
  orderDate: z.string().min(1),
  region: z.string().trim().default(""),
  country: z.string().trim().default(""),
  category: z.string().trim().default(""),
  productName: z.string().trim().default(""),
  channel: z.string().trim().default(""),
  customerType: z.string().trim().default(""),
  salesRep: z.string().trim().default(""),
  quantity: z.number().int().min(0),
  unitPrice: z.number().min(0),
  discountRate: z.number().min(0),
  cogs: z.number().min(0).default(0),
  extraFields: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success)
      return apiError("VALIDATION", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" / "));
    const b = parsed.data;

    const orderDate = parseExcelDate(b.orderDate);
    if (!orderDate) return apiError("VALIDATION", "주문일자 형식 오류(YYYY-MM-DD)");
    const discountRate = normalizeDiscountRate(b.discountRate);
    if (discountRate > 1) return apiError("VALIDATION", "할인율 범위 오류(0~1)");

    const revenue = calcRevenue(b.quantity, b.unitPrice, discountRate);
    const profit = calcProfit(revenue, b.cogs);

    const created = await prisma.salesRecord.create({
      data: {
        companyId: COMPANY_ID,
        orderId: b.orderId,
        orderDate,
        region: b.region,
        country: b.country,
        category: b.category,
        productName: b.productName,
        channel: b.channel,
        customerType: b.customerType,
        salesRep: b.salesRep,
        quantity: b.quantity,
        unitPrice: b.unitPrice,
        discountRate,
        revenue,
        cogs: b.cogs,
        profit,
        extraFields:
          b.extraFields == null
            ? Prisma.JsonNull
            : (b.extraFields as Prisma.InputJsonValue),
      },
    });
    return NextResponse.json(serializeRecord(created), { status: 201 });
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return apiError("DUPLICATE", "이미 존재하는 주문ID입니다.");
    return internalError(e);
  }
}

/** DELETE /api/records?ids=1,2,3 — 다중 삭제 */
export async function DELETE(req: NextRequest) {
  try {
    const idsParam = req.nextUrl.searchParams.get("ids") ?? "";
    const ids = idsParam
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) return apiError("VALIDATION", "삭제할 id가 없습니다.");

    const res = await prisma.salesRecord.deleteMany({
      where: { companyId: COMPANY_ID, id: { in: ids } },
    });
    return NextResponse.json({ deleted: res.count });
  } catch (e: unknown) {
    return internalError(e);
  }
}
