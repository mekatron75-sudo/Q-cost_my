/**
 * app/(main)/sales/page.tsx  — 화면 sales(매출 입력)
 * 역할: Phase 3 골격. 주 API /api/sales. 누적·전월대비는 계산열(저장 금지, DB엔 매출액만)
 * 연결: ActionBar / MonthPicker / ComingSoon / 13_ProjectMap(sales=MANAGER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";
import MonthPicker from "@/components/common/MonthPicker";

export default function SalesPage() {
  return (
    <>
      <ActionBar title="매출 입력" sub="입력 › sales · MANAGER" help="sales">
        <MonthPicker />
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="sales"
        phase="Phase 8"
        role="MANAGER"
        api="/api/sales"
        note="월별 매출액(천원) 입력 · 누적매출액·전월대비(%)는 입력 즉시 재계산(계산열)."
      />
    </>
  );
}
