/**
 * app/api/meta/route.ts
 * 역할: GET /api/meta — 필터 옵션(years/regions/categories) + 부문 목록·배지 건수(API명세.md §8)
 * 연결: Sidebar(부문 배지)·ActionBar(필터 옵션) ← 이 API ← Department/SalesRecord
 * ✅할것: 배지 건수 = 부문별 데이터 건수(1차: SALES=SalesRecord count, 나머지 0)
 * ⛔말것: 부문 목록 하드코딩 금지(Department 테이블이 SSoT)
 * 최근변경: 2026-07-11 최초 작성
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { COMPANY_ID, internalError } from "@/lib/api";

export async function GET() {
  try {
    const [yearsRaw, regionsG, categoriesG, departments, salesCount] =
      await Promise.all([
        prisma.$queryRaw<{ y: number }[]>`
          SELECT DISTINCT EXTRACT(YEAR FROM "orderDate")::int AS y
          FROM "SalesRecord" WHERE "companyId" = ${COMPANY_ID} ORDER BY 1`,
        prisma.salesRecord.groupBy({
          by: ["region"],
          where: { companyId: COMPANY_ID },
          orderBy: { region: "asc" },
        }),
        prisma.salesRecord.groupBy({
          by: ["category"],
          where: { companyId: COMPANY_ID },
          orderBy: { category: "asc" },
        }),
        prisma.department.findMany({
          where: { companyId: COMPANY_ID },
          orderBy: { sortOrder: "asc" },
        }),
        prisma.salesRecord.count({ where: { companyId: COMPANY_ID } }),
      ]);

    return NextResponse.json({
      years: yearsRaw.map((r) => r.y),
      regions: regionsG.map((g) => g.region).filter((v) => v !== ""),
      categories: categoriesG.map((g) => g.category).filter((v) => v !== ""),
      departments: departments.map((d) => ({
        code: d.code,
        name: d.name,
        isActive: d.isActive,
        count: d.code === "SALES" ? salesCount : 0,
      })),
    });
  } catch (e: unknown) {
    return internalError(e);
  }
}
