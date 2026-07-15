/**
 * app/(main)/rate/page.tsx  — 화면 rate(임률·단가 🔒 기밀)
 * 역할: Phase 3 골격. 주 API /api/rates(+import). 조회 MANAGER / 쓰기 ADMIN. 기밀 배너 표시
 * 연결: ActionBar / ConfidentialBanner / ComingSoon / 13_ProjectMap(rate=MANAGER, 쓰기 ADMIN)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";
import ConfidentialBanner from "@/components/common/ConfidentialBanner";

export default function RatePage() {
  return (
    <>
      <ActionBar title="임률·단가 마스터" sub="마스터 › rate · 조회 MANAGER / 쓰기 ADMIN" help="rate">
        <button className="btn" disabled>
          ⬆ Import
        </button>
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ConfidentialBanner />
      <ComingSoon
        screen="rate"
        phase="Phase 10"
        role="MANAGER"
        api="/api/rates (+import)"
        note="기준 임률(S1~S13)·공정별 용기단가 등 기밀 마스터 · VIEWER 접근 403."
      />
    </>
  );
}
