/**
 * app/(main)/target/page.tsx  — 화면 target(연간 목표)
 * 역할: 세션 plantId 주입 → TargetScreen(client)
 * 연결: lib/session / components/target/TargetScreen / 13_ProjectMap(target=ADMIN)
 * 최근변경: 2026-07-15 Phase 8b — 골격 → 입력 화면 이식
 */
import { getSession } from "@/lib/session";
import TargetScreen from "@/components/target/TargetScreen";

export default async function TargetPage() {
  const session = await getSession();
  return <TargetScreen plantId={session.plantId ?? ""} />;
}
