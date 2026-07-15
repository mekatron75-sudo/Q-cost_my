/**
 * app/(main)/cost/page.tsx  — 화면 cost(품질비용 입력)
 * 역할: 세션 plantId를 조회해 인라인 편집 그리드(CostScreen, client)에 주입
 * 연결: lib/session(plantId) / components/cost/CostScreen / 13_ProjectMap(cost=EDITOR)
 * ✅할것: 얇은 서버 래퍼(plantId 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-07-15 Phase 8 — 골격 → 입력 그리드 이식
 */
import { getSession } from "@/lib/session";
import CostScreen from "@/components/cost/CostScreen";

export default async function CostPage() {
  const session = await getSession();
  return <CostScreen plantId={session.plantId ?? ""} />;
}
