/**
 * app/api/dashboard/route.ts  — 화면 home(대시보드)
 * 역할: GET 계산 — 엑셀 DASHBOARD 1:1(금월·누적·비율·목표금액·부서별·KPI·12개월추이). 저장값 없음
 * 연결: lib/query/agg(로드) + lib/calc/agg(buildDashboard) / DB구성 CostEntry·AnnualTarget·Department
 * ✅할것: 조회 orgId+plantId, yearMonth 기준 금월/누적, 전부 GET 계산
 * ⛔말것: 집계 저장 금지, orgId 바디 신뢰 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadDeptNames, loadTarget } from "@/lib/query/agg";
import { buildDashboard } from "@/lib/calc/agg";

const YM_RE = /^\d{4}-\d{2}$/;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");

  const now = new Date();
  const yearMonth = url.searchParams.get("yearMonth")
    ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  if (!YM_RE.test(yearMonth)) throw new ValidationError("yearMonth는 YYYY-MM 형식이어야 합니다");
  const year = parseInt(yearMonth.slice(0, 4), 10);

  const [entries, deptNames, target] = await Promise.all([
    loadAggEntries(session.orgId, plantId, year),
    loadDeptNames(session.orgId),
    loadTarget(session.orgId, plantId, year),
  ]);

  return ok({ plantId, ...buildDashboard(entries, yearMonth, deptNames, target) });
});
