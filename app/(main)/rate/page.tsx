/**
 * app/(main)/rate/page.tsx  — 화면 rate(임률·단가 🔒 기밀)
 * 역할: 세션 plantId·role을 조회해 기밀 마스터 화면(RateScreen, client)에 주입. 조회 MANAGER / 쓰기 ADMIN
 * 연결: lib/session(plantId·role) / components/master/RateScreen / 13_ProjectMap(rate=MANAGER, 쓰기 ADMIN)
 * ✅할것: 얇은 서버 래퍼(plantId·role 주입) — 권한 판정·기밀 통제는 서버 API(requireRole)가 정본
 * 최근변경: 2026-07-16 Phase 10a — 골격(ComingSoon) → 기밀 마스터 화면 이식
 */
import { getSession } from "@/lib/session";
import RateScreen from "@/components/master/RateScreen";

export default async function RatePage() {
  const session = await getSession();
  return <RateScreen plantId={session.plantId ?? ""} role={session.role} />;
}
