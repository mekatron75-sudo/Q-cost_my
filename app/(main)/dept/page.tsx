/**
 * app/(main)/dept/page.tsx  — 화면 dept(부서별 분석)
 * 역할: Phase 3 골격. 주 API /api/analytics/dept(계산·READ 전용). 차트는 Phase 9
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(dept=VIEWER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function DeptPage() {
  return (
    <>
      <ActionBar title="부서별 분석" sub="분석 › dept · VIEWER" help="dept">
        <button className="btn export" disabled>
          ⬇ Export
        </button>
      </ActionBar>
      <ComingSoon
        screen="dept"
        phase="Phase 9"
        role="VIEWER"
        api="/api/analytics/dept"
        note="부서(품질·생산·개발·물류·구매·영업)별 Q-cost 스택·비중(READ 전용)."
      />
    </>
  );
}
