/**
 * app/(main)/org/page.tsx  — 화면 org(조직 관리)
 * 역할: 세션 role을 조회해 공장·부서 관리 화면(OrgScreen, client)에 주입. 조회 VIEWER / 쓰기 ADMIN
 * 연결: lib/session(role) / components/ops/OrgScreen / 13_ProjectMap(org=ADMIN)
 * ✅할것: 얇은 서버 래퍼(role 주입) — 권한 판정은 서버 API가 정본
 * 최근변경: 2026-07-16 Phase 10b — 골격(ComingSoon) → 조직 관리 화면 이식
 */
import { getSession } from "@/lib/session";
import OrgScreen from "@/components/ops/OrgScreen";

export default async function OrgPage() {
  const session = await getSession();
  return <OrgScreen role={session.role} />;
}
