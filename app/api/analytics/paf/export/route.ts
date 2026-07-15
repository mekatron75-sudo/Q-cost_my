/**
 * app/api/analytics/paf/export/route.ts  — PAF 구조 분석 Export (VIEWER)
 * 역할: 적합(A+P) vs 실패(IF+EF) 월별 구조 → xlsx 스트림
 * 연결: lib/query/agg + lib/calc/agg(buildPaf) + lib/export/analyticsExport
 * ✅할것: 조회 orgId+plantId+year, 한글 파일명
 * ⛔말것: 목업 조회 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries } from "@/lib/query/agg";
import { buildPaf } from "@/lib/calc/agg";
import { buildPafWorkbook } from "@/lib/export/analyticsExport";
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
    return xlsxResponse(buildPafWorkbook(buildPaf(entries, year)), `PAF구조분석_${year}.xlsx`);
  } catch (err) {
    return fail(err);
  }
}
