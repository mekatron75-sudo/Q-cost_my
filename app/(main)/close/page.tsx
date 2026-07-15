/**
 * app/(main)/close/page.tsx  — 화면 close(월마감)
 * 역할: Phase 3 골격. 주 API /api/close. MANAGER 이상. 마감월 입력 잠금(423)은 Phase 10
 * 연결: ActionBar / MonthPicker / ComingSoon / 13_ProjectMap(close=MANAGER)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";
import MonthPicker from "@/components/common/MonthPicker";

export default function ClosePage() {
  return (
    <>
      <ActionBar title="월마감" sub="운영 › close · MANAGER" help="close">
        <MonthPicker />
        <button className="btn primary" disabled>
          🗓 마감
        </button>
      </ActionBar>
      <ComingSoon
        screen="close"
        phase="Phase 10"
        role="MANAGER"
        api="/api/close"
        note="월 마감 시 해당월 cost·sales 입력 423 잠금 · 재오픈 지원."
      />
    </>
  );
}
