/**
 * app/(main)/paf-structure/page.tsx  — 화면 paf-structure(고장구조 분석)
 * 역할: 세션 plantId 주입 → PafStructureScreen(client). 데이터·계산은 /api/analytics/paf-structure
 * 연결: lib/session / components/analytics/PafStructureScreen
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { getSession } from "@/lib/session";
import PafStructureScreen from "@/components/analytics/PafStructureScreen";

export default async function PafStructurePage() {
  const session = await getSession();
  return <PafStructureScreen plantId={session.plantId ?? ""} />;
}
