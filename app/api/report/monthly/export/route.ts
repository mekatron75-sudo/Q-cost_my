/**
 * app/api/report/monthly/export/route.ts  — 월간 리포트 Export (MANAGER)
 * 역할: 대시보드 집계 + 금월 건별 → xlsx 3시트(요약·월별추이·건별) 스트림
 * 연결: lib/query/agg·costEntries + lib/calc/agg(buildDashboard) + lib/export/reportExport / DB구성
 * ✅할것: MANAGER 이상, 조회 orgId+plantId, 계산은 agg만, 한글 파일명 UTF-8
 * ⛔말것: 목업/전체테넌트 조회 금지, 계산값 저장 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadDeptNames, loadTarget } from "@/lib/query/agg";
import { loadMonthEntries } from "@/lib/query/costEntries";
import { buildDashboard } from "@/lib/calc/agg";
import { buildReportWorkbook } from "@/lib/export/reportExport";

const YM_RE = /^\d{4}-\d{2}$/;

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "MANAGER");
    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    const now = new Date();
    const yearMonth = url.searchParams.get("yearMonth")
      ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!YM_RE.test(yearMonth)) throw new ValidationError("yearMonth는 YYYY-MM 형식이어야 합니다");
    const year = parseInt(yearMonth.slice(0, 4), 10);

    const [entries, deptNames, target, monthRows] = await Promise.all([
      loadAggEntries(session.orgId, plantId, year),
      loadDeptNames(session.orgId),
      loadTarget(session.orgId, plantId, year),
      loadMonthEntries(session.orgId, plantId, yearMonth),
    ]);
    const dashboard = buildDashboard(entries, yearMonth, deptNames, target);
    const bytes = buildReportWorkbook(dashboard, monthRows);

    const filename = `월간리포트_${yearMonth.replace("-", "")}.xlsx`;
    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="report.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
