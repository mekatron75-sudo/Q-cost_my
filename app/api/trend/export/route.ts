/**
 * app/api/trend/export/route.ts  — 월별 추이 Export (VIEWER)
 * 역할: 연도 추이 집계 → xlsx 스트림
 * 연결: lib/query/agg(loadAggEntries) + lib/calc/agg(buildTrend) + lib/export/analyticsExport / DB구성
 * ✅할것: 조회 orgId+plantId+year, 계산은 agg만, 한글 파일명 UTF-8
 * ⛔말것: 목업/전체테넌트 조회 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries } from "@/lib/query/agg";
import { buildTrend } from "@/lib/calc/agg";
import { buildTrendWorkbook } from "@/lib/export/analyticsExport";
import { xlsxResponse } from "@/lib/export/stream";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "VIEWER");
    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    const year = parseInt(url.searchParams.get("year") ?? String(new Date().getUTCFullYear()), 10);
    if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

    const entries = await loadAggEntries(session.orgId, plantId, year);
    return xlsxResponse(buildTrendWorkbook(buildTrend(entries, year)), `월별추이_${year}.xlsx`);
  } catch (err) {
    return fail(err);
  }
}
