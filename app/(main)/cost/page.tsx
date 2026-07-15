/**
 * app/(main)/cost/page.tsx  — 화면 cost(품질비용 입력)
 * 역할: Phase 3 골격. 주 API /api/cost-entries(+import/export). DataTable 인라인+매핑모달은 Phase 8
 * 연결: ActionBar / MonthPicker / ComingSoon / 13_ProjectMap(cost=EDITOR)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";
import MonthPicker from "@/components/common/MonthPicker";

export default function CostPage() {
  return (
    <>
      <ActionBar title="품질비용 입력" sub="입력 › cost · EDITOR" help="cost">
        <MonthPicker />
        <button className="btn" disabled>
          ⬆ Import
        </button>
        <button className="btn export" disabled>
          ⬇ Export
        </button>
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="cost"
        phase="Phase 8"
        role="EDITOR"
        api="/api/cost-entries (+import/export)"
        note="엑셀 B~S열 원장 · 인건비/합계는 계산열(저장 금지) · v7 컬럼매핑 모달."
      />
    </>
  );
}
