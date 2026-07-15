/**
 * lib/query/sales.ts — 매출 연도 조회(누적·전월대비 계산 포함) 공용 쿼리
 * 역할: (orgId,plantId,year) MonthlySales 조회 → buildSalesYear로 12개월 계산. GET·Export가 공용
 * 연결: app/api/sales/route(GET)·export/route / lib/serialize/sales(buildSalesYear) / DB구성 MonthlySales
 * ✅할것: 조회 orgId+plantId+year 조건, Decimal→number 변환
 * ⛔말것: 계산값 저장 금지. (라우트 파일에서 헬퍼 export 금지 규칙 회피 위해 별도 모듈)
 * 최근변경: 2026-07-15 Phase 5b — sales/route.ts에서 분리(Next 라우트 export 제약)
 */
import { prisma } from "@/lib/prisma";
import { buildSalesYear, type SalesMonthRow } from "@/lib/serialize/sales";

export async function loadSalesYear(orgId: string, plantId: string, year: number): Promise<SalesMonthRow[]> {
  const rows = await prisma.monthlySales.findMany({
    where: { orgId, plantId, year },
    select: { month: true, amount: true },
  });
  return buildSalesYear(rows.map((r) => ({ month: r.month, amount: Number(r.amount) })));
}
