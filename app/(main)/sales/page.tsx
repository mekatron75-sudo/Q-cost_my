/**
 * app/(main)/sales/page.tsx  — 화면 sales(매출 입력)
 * 역할: 세션 plantId 주입 → SalesScreen(client)
 * 연결: lib/session / components/sales/SalesScreen / 13_ProjectMap(sales=MANAGER)
 * 최근변경: 2026-07-15 Phase 8b — 골격 → 입력 화면 이식
 */
import { getSession } from "@/lib/session";
import SalesScreen from "@/components/sales/SalesScreen";

export default async function SalesPage() {
  const session = await getSession();
  return <SalesScreen plantId={session.plantId ?? ""} />;
}
