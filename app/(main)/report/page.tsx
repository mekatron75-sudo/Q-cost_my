/**
 * app/(main)/report/page.tsx  — 화면 report(월간 리포트)
 * 역할: Phase 3 골격. 주 API /api/report/monthly(+export). MANAGER 이상. 리포트·Export는 Phase 9
 * 연결: ActionBar / MonthPicker / ComingSoon / 13_ProjectMap(report=MANAGER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";
import MonthPicker from "@/components/common/MonthPicker";

export default function ReportPage() {
  return (
    <>
      <ActionBar title="월간 리포트" sub="분석 › report · MANAGER" help="report">
        <MonthPicker />
        <button className="btn export" disabled>
          ⬇ Export
        </button>
      </ActionBar>
      <ComingSoon
        screen="report"
        phase="Phase 9"
        role="MANAGER"
        api="/api/report/monthly (+export)"
        note="월간 종합 리포트(요약·표·차트) + 엑셀 Export."
      />
    </>
  );
}
