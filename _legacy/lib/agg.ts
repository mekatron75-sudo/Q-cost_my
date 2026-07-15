/**
 * lib/agg.ts
 * 역할: F2 대시보드 집계 쿼리 모음 — KPI/월별/지역/분류/TOP8/채널/담당자/버블 (항상 DB 집계)
 * 연결: /api/dashboard(route), __tests__/dashboard.test.ts / lib/prisma.ts
 * ✅할것: Prisma groupBy 우선, 월별만 $queryRaw. 모든 쿼리에 companyId 조건
 * ⛔말것: 클라이언트 재집계용 원본 반환 금지, 하드코딩 집계값 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/calc";

export interface DashboardFilters {
  year?: number;
  region?: string;
  category?: string;
}

/** API명세.md §1 응답 형태 그대로 */
export interface DashboardData {
  count: number;
  rev: number;
  op: number;
  monthly: [number, number][]; // 12칸 [매출, 이익]
  region: Record<string, number>;
  category: Record<string, number>;
  top: [string, number][]; // TOP8 [제품명, 매출]
  channel: Record<string, Record<string, number>>; // 채널 → 고객유형 → 이익
  reps: [string, number, number][]; // TOP10 [이름, 매출, 이익]
  bubble: [string, number, number, number][]; // [이름, 평균할인%, 이익률%, 매출]
}

function yearRange(year: number): { gte: Date; lt: Date } {
  return {
    gte: new Date(Date.UTC(year, 0, 1)),
    lt: new Date(Date.UTC(year + 1, 0, 1)),
  };
}

export function buildWhere(
  companyId: number,
  f: DashboardFilters
): Prisma.SalesRecordWhereInput {
  return {
    companyId,
    ...(f.year !== undefined ? { orderDate: yearRange(f.year) } : {}),
    ...(f.region ? { region: f.region } : {}),
    ...(f.category ? { category: f.category } : {}),
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: Prisma.Decimal | number | null | undefined) => Number(v ?? 0);

export async function getDashboard(
  companyId: number,
  f: DashboardFilters
): Promise<DashboardData> {
  const where = buildWhere(companyId, f);

  // 월별 집계만 raw(date_trunc 필요) — 동일 필터를 SQL 조건으로 구성
  const conds = [Prisma.sql`"companyId" = ${companyId}`];
  if (f.year !== undefined) {
    const r = yearRange(f.year);
    conds.push(Prisma.sql`"orderDate" >= ${r.gte} AND "orderDate" < ${r.lt}`);
  }
  if (f.region) conds.push(Prisma.sql`"region" = ${f.region}`);
  if (f.category) conds.push(Prisma.sql`"category" = ${f.category}`);
  const condSql = Prisma.join(conds, " AND ");

  const [totals, monthlyRaw, regionG, categoryG, topG, channelG, repsG, bubbleG] =
    await Promise.all([
      prisma.salesRecord.aggregate({
        where,
        _sum: { revenue: true, profit: true },
        _count: true,
      }),
      prisma.$queryRaw<{ m: number; rev: number; op: number }[]>`
        SELECT EXTRACT(MONTH FROM "orderDate")::int AS m,
               COALESCE(SUM("revenue"), 0)::float AS rev,
               COALESCE(SUM("profit"), 0)::float AS op
        FROM "SalesRecord" WHERE ${condSql} GROUP BY 1`,
      prisma.salesRecord.groupBy({
        by: ["region"],
        where,
        _sum: { revenue: true },
      }),
      prisma.salesRecord.groupBy({
        by: ["category"],
        where,
        _sum: { revenue: true },
      }),
      prisma.salesRecord.groupBy({
        by: ["productName"],
        where,
        _sum: { revenue: true },
        orderBy: { _sum: { revenue: "desc" } },
        take: 8,
      }),
      prisma.salesRecord.groupBy({
        by: ["channel", "customerType"],
        where,
        _sum: { profit: true },
      }),
      prisma.salesRecord.groupBy({
        by: ["salesRep"],
        where,
        _sum: { revenue: true, profit: true },
        orderBy: { _sum: { revenue: "desc" } },
        take: 10,
      }),
      prisma.salesRecord.groupBy({
        by: ["salesRep"],
        where,
        _sum: { revenue: true, profit: true },
        _avg: { discountRate: true },
      }),
    ]);

  const monthly: [number, number][] = Array.from({ length: 12 }, () => [0, 0]);
  for (const r of monthlyRaw) {
    if (r.m >= 1 && r.m <= 12)
      monthly[r.m - 1] = [round2(r.rev), round2(r.op)];
  }

  const region: Record<string, number> = {};
  for (const g of regionG) region[g.region] = round2(num(g._sum.revenue));

  const category: Record<string, number> = {};
  for (const g of categoryG) category[g.category] = round2(num(g._sum.revenue));

  const channel: Record<string, Record<string, number>> = {};
  for (const g of channelG) {
    (channel[g.channel] ??= {})[g.customerType] = round2(num(g._sum.profit));
  }

  return {
    count: totals._count,
    rev: round2(num(totals._sum.revenue)),
    op: round2(num(totals._sum.profit)),
    monthly,
    region,
    category,
    top: topG.map((g) => [g.productName, round2(num(g._sum.revenue))]),
    channel,
    reps: repsG.map((g) => [
      g.salesRep,
      round2(num(g._sum.revenue)),
      round2(num(g._sum.profit)),
    ]),
    bubble: bubbleG.map((g) => {
      const rev = num(g._sum.revenue);
      return [
        g.salesRep,
        round1(num(g._avg.discountRate) * 100),
        rev > 0 ? round1((num(g._sum.profit) / rev) * 100) : 0,
        round2(rev),
      ];
    }),
  };
}
