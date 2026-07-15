/**
 * app/(main)/trend/page.tsx  — 화면 trend(월별 추이)
 * 역할: 세션 plantId 주입 → TrendScreen(client). 데이터·계산은 /api/trend
 * 연결: lib/session / components/analytics/TrendScreen / 13_ProjectMap(trend=VIEWER)
 * 최근변경: 2026-07-15 Phase 9 — 골격 → 분석 화면 이식
 */
import { getSession } from "@/lib/session";
import TrendScreen from "@/components/analytics/TrendScreen";

export default async function TrendPage() {
  const session = await getSession();
  return <TrendScreen plantId={session.plantId ?? ""} />;
}
