/**
 * app/api/dashboard/alerts/route.ts  — 화면 home(대시보드) "Q-cost 경고 알림" 패널
 * 역할: GET 계산 — /api/dashboard와 동일 소스로 집계 후 lib/calc/alerts(buildAlerts)로 규칙 판정. 저장값 없음
 * 연결: lib/query/agg(로드) + lib/calc/agg(buildDashboard) + lib/calc/alerts(buildAlerts)
 * ✅할것: 조회 orgId+plantId, yearMonth 기준, 전부 GET 계산(대시보드와 동일 KPI 재사용)
 * ⛔말것: 집계 저장 금지, 새 임계값 로직을 여기 두지 말 것(lib/calc/alerts.ts가 정본)
 * 최근변경: 2026-08-24 대시보드 확장 Phase D 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadDeptNames, loadTarget } from "@/lib/query/agg";
import { buildDashboard } from "@/lib/calc/agg";
import { buildAlerts } from "@/lib/calc/alerts";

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
  const dash = buildDashboard(entries, yearMonth, deptNames, target);

  return ok({ plantId, yearMonth, alerts: buildAlerts(dash) });
});
