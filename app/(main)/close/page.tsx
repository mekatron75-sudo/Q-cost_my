/**
 * app/(main)/close/page.tsx  — 화면 close(월마감)
 * 역할: 세션 plantId·role을 조회해 월마감 화면(CloseScreen, client)에 주입. 마감 MANAGER / 재오픈 ADMIN
 * 연결: lib/session(plantId·role) / components/ops/CloseScreen / 13_ProjectMap(close=MANAGER)
 * ✅할것: 얇은 서버 래퍼(plantId·role 주입) — 권한 판정은 서버 API가 정본
 * 최근변경: 2026-07-16 Phase 10b — 골격(ComingSoon) → 월마감 화면 이식
 */
import { getSession } from "@/lib/session";
import CloseScreen from "@/components/ops/CloseScreen";

export default async function ClosePage() {
  const session = await getSession();
  return <CloseScreen plantId={session.plantId ?? ""} role={session.role} />;
}
