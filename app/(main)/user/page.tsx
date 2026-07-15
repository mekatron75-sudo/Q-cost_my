/**
 * app/(main)/user/page.tsx  — 화면 user(사용자·권한)
 * 역할: 세션 role을 조회해 사용자 관리 화면(UserScreen, client)에 주입. ADMIN만 열람·수정
 * 연결: lib/session(role) / components/ops/UserScreen / 13_ProjectMap(user=ADMIN)
 * ✅할것: 얇은 서버 래퍼(role 주입) — 권한 판정은 서버 API가 정본. 신규 생성 없음(Phase 11)
 * 최근변경: 2026-07-16 Phase 10b — 골격(ComingSoon) → 사용자 관리 화면 이식
 */
import { getSession } from "@/lib/session";
import UserScreen from "@/components/ops/UserScreen";

export default async function UserPage() {
  const session = await getSession();
  return <UserScreen role={session.role} />;
}
