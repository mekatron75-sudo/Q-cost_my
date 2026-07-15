/**
 * app/(main)/paf/page.tsx  — 화면 paf(PAF 구조 분석)
 * 역할: Phase 3 골격. 주 API /api/analytics/paf(계산·READ 전용). 도넛·구조 분석은 Phase 9
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(paf=VIEWER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function PafPage() {
  return (
    <>
      <ActionBar title="PAF 구조 분석" sub="분석 › paf · VIEWER" help="paf">
        <button className="btn export" disabled>
          ⬇ Export
        </button>
      </ActionBar>
      <ComingSoon
        screen="paf"
        phase="Phase 9"
        role="VIEWER"
        api="/api/analytics/paf"
        note="예방(P)·평가(A)·내부실패(IF)·외부실패(EF) 구조 비중·추이(READ 전용)."
      />
    </>
  );
}
