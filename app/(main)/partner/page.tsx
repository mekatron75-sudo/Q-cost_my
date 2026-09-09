/**
 * app/(main)/partner/page.tsx  — 화면 partner(협력사·고객사 마스터)
 * 역할: 세션 role을 조회해 협력사 CRUD 그리드(PartnerScreen, client)에 주입. 조회 VIEWER / 쓰기 ADMIN
 * 연결: lib/session(role) / components/master/PartnerScreen
 * ✅할것: 얇은 서버 래퍼(role 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { getSession } from "@/lib/session";
import PartnerScreen from "@/components/master/PartnerScreen";

export default async function PartnerPage() {
  const session = await getSession();
  return <PartnerScreen role={session.role} />;
}
