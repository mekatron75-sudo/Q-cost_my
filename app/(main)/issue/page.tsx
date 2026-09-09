/**
 * app/(main)/issue/page.tsx  — 화면 issue(이슈 관리)
 * 역할: 세션 role·deptId를 조회해 이슈 그리드(IssueScreen, client)에 주입. 조회 VIEWER / 쓰기 EDITOR+(자기부서)
 * 연결: lib/session(role·deptId) / components/ops/IssueScreen
 * ✅할것: 얇은 서버 래퍼(role·deptId 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { getSession } from "@/lib/session";
import IssueScreen from "@/components/ops/IssueScreen";

export default async function IssuePage() {
  const session = await getSession();
  return <IssueScreen role={session.role} deptId={session.deptId} />;
}
