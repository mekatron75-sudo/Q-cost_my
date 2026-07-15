/**
 * app/(main)/dept/page.tsx  — 화면 dept(부서별 분석)
 * 역할: 세션 plantId 주입 → DeptScreen(client). 데이터·계산은 /api/analytics/dept
 * 연결: lib/session / components/analytics/DeptScreen / 13_ProjectMap(dept=VIEWER)
 * 최근변경: 2026-07-15 Phase 9 — 골격 → 분석 화면 이식
 */
import { getSession } from "@/lib/session";
import DeptScreen from "@/components/analytics/DeptScreen";

export default async function DeptPage() {
  const session = await getSession();
  return <DeptScreen plantId={session.plantId ?? ""} />;
}
