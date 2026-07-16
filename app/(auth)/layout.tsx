/**
 * app/(auth)/layout.tsx  — 인증 화면(로그인·최초 비밀번호 변경) 공통 셸
 * 역할: 메인 프레임(Topbar/Sidebar) 없이 중앙 정렬 컨테이너만 제공. 테마는 root layout(html[data-theme])에서 상속
 * 연결: app/(auth)/login·change-password / styles/globals.css(.auth-wrap)
 * ✅할것: 프레임 미포함(미인증/강제변경 상태 전용), 테마 토큰만 사용
 * ⛔말것: 여기서 세션·DB 조회 금지(각 page가 담당)
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="auth-wrap">{children}</div>;
}
