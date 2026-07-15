/**
 * app/page.tsx
 * 역할: 루트(/) — 대시보드 home으로 이동. Q-cost 앱의 기본 진입점.
 * 연결: /home (Phase 7에서 인터랙티브 대시보드 구현)
 * ✅할것: 루트 접근 시 /home로 redirect
 * ⛔말것: 여기에 화면 로직·목업데이터 금지
 * 최근변경: 2026-07-15 Phase 0 최초 작성
 */
import { redirect } from "next/navigation";

export default function RootPage() {
  redirect("/home");
}
