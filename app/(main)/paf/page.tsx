/**
 * app/(main)/paf/page.tsx  — 화면 paf(PAF 구조 분석)
 * 역할: 세션 plantId 주입 → PafScreen(client). 데이터·계산은 /api/analytics/paf
 * 연결: lib/session / components/analytics/PafScreen / 13_ProjectMap(paf=VIEWER)
 * 최근변경: 2026-07-15 Phase 9 — 골격 → 분석 화면 이식
 */
import { getSession } from "@/lib/session";
import PafScreen from "@/components/analytics/PafScreen";

export default async function PafPage() {
  const session = await getSession();
  return <PafScreen plantId={session.plantId ?? ""} />;
}
