/**
 * app/(main)/trend/page.tsx  — 화면 trend(월별 추이)
 * 역할: Phase 3 골격. 주 API /api/trend(계산·READ 전용). 차트는 Phase 9
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(trend=VIEWER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function TrendPage() {
  return (
    <>
      <ActionBar title="월별 추이" sub="분석 › trend · VIEWER" help="trend">
        <button className="btn export" disabled>
          ⬇ Export
        </button>
      </ActionBar>
      <ComingSoon
        screen="trend"
        phase="Phase 9"
        role="VIEWER"
        api="/api/trend"
        note="월별 Q-cost·매출·KPI 추이(READ 전용 계산)."
      />
    </>
  );
}
