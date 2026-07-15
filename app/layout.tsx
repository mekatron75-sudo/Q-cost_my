/**
 * app/layout.tsx
 * 역할: Q-cost SaaS 전역 루트 레이아웃 (Phase 0 임시 — 최소 골격). Phase 3에서 AppFrame(Topbar/Sidebar/ActionBar·테마3종)으로 교체.
 * 연결: 전 화면(home·cost·sales·target·trend·dept·paf·report·code·rate·close·org·user) 공통 래퍼
 * ✅할것: DB 의존 없는 순수 셸 유지(Phase 1 스키마 교체 중에도 부팅 가능), globals.css 로드
 * ⛔말것: localStorage 테마 저장 금지, body 스크롤 금지, 여기서 DB 조회 금지(Phase 3 프레임이 담당)
 * 최근변경: 2026-07-15 Phase 0 — 레거시 kpi-board 레이아웃을 _legacy로 격리하고 중립 셸로 신설
 */
import type { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Q-cost 관리 SaaS",
  description: "품질비용(Q-cost) 관리 — 엑셀 Import로 자동 생성되는 성과 대시보드",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" data-theme="blue">
      <body>{children}</body>
    </html>
  );
}
