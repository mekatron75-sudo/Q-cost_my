/**
 * app/api/report/monthly/route.ts  — 화면 report(월간 리포트, MANAGER)
 * 역할: GET 계산 — 대시보드 집계 + 금월 상위 비용 건 Top10 + 전월대비. 저장값 없음
 * 연결: lib/query/agg·costEntries + lib/calc/agg(buildDashboard) / DB구성
 * ✅할것: MANAGER 이상, 조회 orgId+plantId, 전월대비는 추이에서 파생, 전부 GET 계산
 * ⛔말것: 집계 저장 금지, VIEWER 접근 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadDeptNames, loadTarget } from "@/lib/query/agg";
import { loadMonthEntries } from "@/lib/query/costEntries";
import { buildDashboard } from "@/lib/calc/agg";
import { momPercent } from "@/lib/calc/formulas";

const YM_RE = /^\d{4}-\d{2}$/;

export const GET = handle(async (req) => {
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
  const month = parseInt(yearMonth.slice(5, 7), 10);

  const [entries, deptNames, target, monthRows] = await Promise.all([
    loadAggEntries(session.orgId, plantId, year),
    loadDeptNames(session.orgId),
    loadTarget(session.orgId, plantId, year),
    loadMonthEntries(session.orgId, plantId, yearMonth),
  ]);
  const dashboard = buildDashboard(entries, yearMonth, deptNames, target);

  const top = [...monthRows]
    .sort((a, b) => b.total - a.total)
    .slice(0, 10)
    .map((e) => ({
      occurredOn: e.occurredOn, deptName: e.deptName, category: e.category,
      code: e.code, codeName: e.codeName, detail: e.detail, total: e.total,
    }));

  // 전월대비(합계) — 추이에서 파생
  const prevYm = month > 1 ? `${year}-${String(month - 1).padStart(2, "0")}` : null;
  const prevTotal = prevYm ? dashboard.trend.find((t) => t.yearMonth === prevYm)?.total ?? 0 : null;
  const momCompare = {
    prevYearMonth: prevYm,
    prevTotal,
    currentTotal: dashboard.month.total,
    momPercent: prevYm ? momPercent(dashboard.month.total, prevTotal) : null,
  };

  return ok({ plantId, yearMonth, dashboard, top, momCompare });
});
