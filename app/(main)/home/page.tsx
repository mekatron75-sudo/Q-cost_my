/**
 * app/(main)/home/page.tsx  — 화면 home(대시보드)
 * 역할: Phase 3 골격. 주 API /api/dashboard(계산). 인터랙티브 차트·드릴다운은 Phase 7 구현
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(home=VIEWER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function HomePage() {
  return (
    <>
      <ActionBar title="대시보드" sub="홈 › 인터랙티브 · 드릴다운" help="home">
        <button className="btn export" disabled>
          ⬇ Export
        </button>
      </ActionBar>
      <ComingSoon
        screen="home"
        phase="Phase 7"
        role="VIEWER"
        api="/api/dashboard"
        note="KPI 4카드 · PAF 도넛 드릴다운 · 부서 스택 · 월추이 (실측 26,236.435천원)."
      />
    </>
  );
}
