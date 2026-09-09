/**
 * app/(main)/task/page.tsx  — 화면 task(과제 현황)
 * 역할: 세션 role·deptId를 조회해 과제 그리드(TaskScreen, client)에 주입. 조회 VIEWER / 쓰기 EDITOR+(자기부서)
 * 연결: lib/session(role·deptId) / components/ops/TaskScreen
 * ✅할것: 얇은 서버 래퍼(role·deptId 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { getSession } from "@/lib/session";
import TaskScreen from "@/components/ops/TaskScreen";

export default async function TaskPage() {
  const session = await getSession();
  return <TaskScreen role={session.role} deptId={session.deptId} />;
}
