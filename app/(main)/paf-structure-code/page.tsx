/**
 * app/(main)/paf-structure-code/page.tsx  — 화면 paf-structure-code(PAF 구조분류 마스터)
 * 역할: 세션 role을 조회해 PAF 구조분류 CRUD 그리드(PafStructureCodeScreen, client)에 주입. 조회 VIEWER / 쓰기 ADMIN
 * 연결: lib/session(role) / components/master/PafStructureCodeScreen
 * ✅할것: 얇은 서버 래퍼(role 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { getSession } from "@/lib/session";
import PafStructureCodeScreen from "@/components/master/PafStructureCodeScreen";

export default async function PafStructureCodePage() {
  const session = await getSession();
  return <PafStructureCodeScreen role={session.role} />;
}
