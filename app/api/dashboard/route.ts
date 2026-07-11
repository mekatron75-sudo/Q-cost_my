/**
 * app/api/dashboard/route.ts
 * 역할: GET /api/dashboard — 대시보드 집계(API명세.md §1). 필터: year/region/category
 * 연결: 화면1(/) ← 이 API ← lib/agg.ts(getDashboard) ← SalesRecord
 * ✅할것: 집계는 전부 lib/agg.ts 위임, 항상 companyId 조건
 * ⛔말것: 라우트에서 직접 집계 쿼리 작성 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { getDashboard } from "@/lib/agg";
import { COMPANY_ID, internalError, parseChoiceParam, parseYearParam } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const data = await getDashboard(COMPANY_ID, {
      year: parseYearParam(sp.get("year")),
      region: parseChoiceParam(sp.get("region")),
      category: parseChoiceParam(sp.get("category")),
    });
    return NextResponse.json(data);
  } catch (e: unknown) {
    return internalError(e);
  }
}
