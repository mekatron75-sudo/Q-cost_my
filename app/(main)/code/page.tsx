/**
 * app/(main)/code/page.tsx  — 화면 code(Q-cost 체계)
 * 역할: 세션 role을 조회해 코드 CRUD 그리드(CodeScreen, client)에 주입. 조회 VIEWER / 쓰기 ADMIN
 * 연결: lib/session(role) / components/master/CodeScreen / 13_ProjectMap(code=VIEWER, 쓰기 ADMIN)
 * ✅할것: 얇은 서버 래퍼(role 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-07-16 Phase 10a — 골격(ComingSoon) → CRUD 화면 이식
 */
import { getSession } from "@/lib/session";
import CodeScreen from "@/components/master/CodeScreen";

export default async function CodePage() {
  const session = await getSession();
  return <CodeScreen role={session.role} />;
}
