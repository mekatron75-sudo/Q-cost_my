/**
 * app/api/records/[id]/route.ts
 * 역할: PUT(단건 수정)·DELETE(단건 삭제) — API명세.md §4·5
 * 연결: 화면2 인라인 편집·삭제 ← 이 API ← SalesRecord / lib/calc.ts(재계산)
 * ✅할것: quantity/unitPrice/discountRate/cogs 변경 시 revenue·profit 서버 재계산(F4)
 * ⛔말것: 클라이언트가 보낸 revenue/profit 저장 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { calcRevenue, calcProfit } from "@/lib/calc";
import { normalizeDiscountRate, parseExcelDate } from "@/lib/excel";
import { serializeRecord } from "@/lib/exporter";
import { COMPANY_ID, apiError, internalError } from "@/lib/api";

const updateSchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  orderDate: z.string().min(1).optional(),
  region: z.string().trim().optional(),
  country: z.string().trim().optional(),
  category: z.string().trim().optional(),
  productName: z.string().trim().optional(),
  channel: z.string().trim().optional(),
  customerType: z.string().trim().optional(),
  salesRep: z.string().trim().optional(),
  quantity: z.number().int().min(0).optional(),
  unitPrice: z.number().min(0).optional(),
  discountRate: z.number().min(0).optional(),
  cogs: z.number().min(0).optional(),
  extraFields: z.record(z.string(), z.unknown()).nullable().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) return apiError("VALIDATION", "잘못된 id");

    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success)
      return apiError("VALIDATION", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" / "));
    const b = parsed.data;

    const existing = await prisma.salesRecord.findFirst({
      where: { id, companyId: COMPANY_ID },
    });
    if (!existing) return apiError("NOT_FOUND", "레코드를 찾을 수 없습니다.");

    let orderDate: Date | undefined;
    if (b.orderDate !== undefined) {
      const d = parseExcelDate(b.orderDate);
      if (!d) return apiError("VALIDATION", "주문일자 형식 오류(YYYY-MM-DD)");
      orderDate = d;
    }
    const discountRate =
      b.discountRate !== undefined
        ? normalizeDiscountRate(b.discountRate)
        : undefined;
    if (discountRate !== undefined && discountRate > 1)
      return apiError("VALIDATION", "할인율 범위 오류(0~1)");

    // 파생값 재계산: 수량·단가·할인율·원가 중 하나라도 바뀌면 병합값으로 서버 재계산
    const quantity = b.quantity ?? existing.quantity;
    const unitPrice = b.unitPrice ?? Number(existing.unitPrice);
    const disc = discountRate ?? Number(existing.discountRate);
    const cogs = b.cogs ?? Number(existing.cogs);
    const revenue = calcRevenue(quantity, unitPrice, disc);
    const profit = calcProfit(revenue, cogs);

    const updated = await prisma.salesRecord.update({
      where: { id },
      data: {
        ...(b.orderId !== undefined ? { orderId: b.orderId } : {}),
        ...(orderDate !== undefined ? { orderDate } : {}),
        ...(b.region !== undefined ? { region: b.region } : {}),
        ...(b.country !== undefined ? { country: b.country } : {}),
        ...(b.category !== undefined ? { category: b.category } : {}),
        ...(b.productName !== undefined ? { productName: b.productName } : {}),
        ...(b.channel !== undefined ? { channel: b.channel } : {}),
        ...(b.customerType !== undefined ? { customerType: b.customerType } : {}),
        ...(b.salesRep !== undefined ? { salesRep: b.salesRep } : {}),
        ...(b.extraFields !== undefined
          ? {
              extraFields:
                b.extraFields === null
                  ? Prisma.JsonNull
                  : (b.extraFields as Prisma.InputJsonValue),
            }
          : {}),
        quantity,
        unitPrice,
        discountRate: disc,
        cogs,
        revenue,
        profit,
      },
    });
    return NextResponse.json(serializeRecord(updated));
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return apiError("DUPLICATE", "이미 존재하는 주문ID입니다.");
    return internalError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) return apiError("VALIDATION", "잘못된 id");

    const res = await prisma.salesRecord.deleteMany({
      where: { id, companyId: COMPANY_ID },
    });
    if (res.count === 0) return apiError("NOT_FOUND", "레코드를 찾을 수 없습니다.");
    return NextResponse.json({ deleted: 1 });
  } catch (e: unknown) {
    return internalError(e);
  }
}
