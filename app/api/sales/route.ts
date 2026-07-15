/**
 * app/api/sales/route.ts  — 화면 sales(매출 입력)
 * 역할: GET(연 12개월 + 누적·전월대비 계산) / PUT(월 단위 upsert, 마감월 423, MANAGER)
 * 연결: lib/serialize/sales(계산) / lib/zod/sales / lib/db/tenant(마감·감사) / DB구성 MonthlySales
 * ✅할것: 조회는 orgId+plantId+year, 없는 달 0 채움, 쓰기는 월별 마감 가드+트랜잭션+AuditLog
 * ⛔말것: 누적·전월대비 DB 저장 금지, orgId 바디 신뢰 금지, VIEWER 쓰기 금지(MANAGER)
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertMonthOpen, assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { SalesPut } from "@/lib/zod/sales";
import { buildSalesYear } from "@/lib/serialize/sales";

const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** 연도 매출 조회 → 12개월 배열(누적·전월대비 포함). */
export async function loadSalesYear(orgId: string, plantId: string, year: number) {
  const rows = await prisma.monthlySales.findMany({
    where: { orgId, plantId, year },
    select: { month: true, amount: true },
  });
  return buildSalesYear(rows.map((r) => ({ month: r.month, amount: Number(r.amount) })));
}

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const yearRaw = url.searchParams.get("year");
  const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
  if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

  const months = await loadSalesYear(session.orgId, plantId, year);
  return ok({ plantId, year, months, totalCumulative: months[11].cumulative });
});

export const PUT = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "MANAGER");
  const body = SalesPut.parse(await req.json());
  await assertPlantInOrg(session.orgId, body.plantId);

  // 대상 월 마감 가드(하나라도 마감이면 423)
  for (const m of body.months) {
    await assertMonthOpen(session.orgId, body.plantId, ym(body.year, m.month));
  }

  await prisma.$transaction(async (tx) => {
    for (const m of body.months) {
      await tx.monthlySales.upsert({
        where: { plantId_year_month: { plantId: body.plantId, year: body.year, month: m.month } },
        update: { amount: m.amount },
        create: {
          orgId: session.orgId,
          plantId: body.plantId,
          year: body.year,
          month: m.month,
          amount: m.amount,
        },
      });
    }
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "UPDATE",
      table: "MonthlySales",
      diff: { year: body.year, months: body.months.map((m) => m.month) },
    });
  });

  const months = await loadSalesYear(session.orgId, body.plantId, body.year);
  return ok({ plantId: body.plantId, year: body.year, months, totalCumulative: months[11].cumulative });
});
