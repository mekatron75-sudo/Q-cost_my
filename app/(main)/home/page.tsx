/**
 * app/(main)/home/page.tsx  — 화면 home(대시보드)
 * 역할: 인터랙티브 대시보드(HomeDashboard) 마운트. 데이터·계산은 전부 서버 API(/api/dashboard 등)
 * 연결: components/dashboard/HomeDashboard(클라이언트) / 13_ProjectMap(home=VIEWER)
 * ✅할것: 얇은 서버 래퍼(세션 프레임은 (main)/layout이 담당), 목업·계산 재구현 금지
 * 최근변경: 2026-07-15 Phase 7 — 골격 → 인터랙티브 대시보드 이식
 */
import HomeDashboard from "@/components/dashboard/HomeDashboard";

export default function HomePage() {
  return <HomeDashboard />;
}
