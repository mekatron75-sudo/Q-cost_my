/**
 * app/(main)/target/page.tsx  — 화면 target(연간 목표)
 * 역할: Phase 3 골격. 주 API /api/targets. 목표비율(합 1%)·환산 목표금액은 계산열
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(target=ADMIN)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function TargetPage() {
  return (
    <>
      <ActionBar title="연간 목표" sub="마스터 › target · ADMIN" help="target">
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="target"
        phase="Phase 8"
        role="ADMIN"
        api="/api/targets"
        note="분류별 목표비율(A/P/IF/EF, 합 1%) 입력 · 환산 목표금액(천원)은 매출목표×비율 계산."
      />
    </>
  );
}
