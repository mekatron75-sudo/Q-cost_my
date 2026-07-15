/**
 * app/api/analytics/dept/export/route.ts  — 부서별 분석 Export (VIEWER)
 * 역할: 부서×분류 집계(mode month|cum) → xlsx 스트림
 * 연결: lib/query/agg + lib/calc/agg(buildDept·필터) + lib/export/analyticsExport
 * ✅할것: 조회 orgId+plantId, mode 필터, 한글 파일명
 * ⛔말것: 목업 조회 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadDeptNames } from "@/lib/query/agg";
import { buildDept, monthEntries, cumulativeEntries } from "@/lib/calc/agg";
import { buildDeptWorkbook } from "@/lib/export/analyticsExport";
import { xlsxResponse } from "@/lib/export/stream";

const YM_RE = /^\d{4}-\d{2}$/;

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "VIEWER");
    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    const now = new Date();
    const yearMonth = url.searchParams.get("yearMonth")
      ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!YM_RE.test(yearMonth)) throw new ValidationError("yearMonth는 YYYY-MM 형식이어야 합니다");
    const mode = url.searchParams.get("mode") === "cum" ? "cum" : "month";
    const year = parseInt(yearMonth.slice(0, 4), 10);

    const [all, deptNames] = await Promise.all([
      loadAggEntries(session.orgId, plantId, year),
      loadDeptNames(session.orgId),
    ]);
    const scoped = mode === "cum" ? cumulativeEntries(all, yearMonth) : monthEntries(all, yearMonth);
    return xlsxResponse(buildDeptWorkbook(buildDept(scoped, deptNames)), `부서별분석_${yearMonth.replace("-", "")}_${mode}.xlsx`);
  } catch (err) {
    return fail(err);
  }
}
