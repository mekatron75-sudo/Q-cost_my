/**
 * app/(main)/report/page.tsx  — 화면 report(월간 리포트)
 * 역할: 세션 plantId 주입 → ReportScreen(client). 데이터·계산은 /api/report/monthly
 * 연결: lib/session / components/analytics/ReportScreen / 13_ProjectMap(report=MANAGER)
 * 최근변경: 2026-07-15 Phase 9 — 골격 → 분석 화면 이식
 */
import { getSession } from "@/lib/session";
import ReportScreen from "@/components/analytics/ReportScreen";

export default async function ReportPage() {
  const session = await getSession();
  return <ReportScreen plantId={session.plantId ?? ""} />;
}
