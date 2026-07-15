/**
 * app/(main)/code/page.tsx  — 화면 code(Q-cost 체계)
 * 역할: Phase 3 골격. 주 API /api/codes. 조회 VIEWER / 쓰기 ADMIN. 표준 34코드 + 체계(참조) Import는 Phase 10
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(code=VIEWER, 쓰기 ADMIN)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function CodePage() {
  return (
    <>
      <ActionBar title="Q-cost 체계" sub="마스터 › code · 쓰기 ADMIN" help="code">
        <button className="btn" disabled>
          ⬆ Import
        </button>
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="code"
        phase="Phase 10"
        role="VIEWER"
        api="/api/codes"
        note="표준 34코드(A1~11·P1~9·IF1~8·EF1~6) · 체계(참조) 시트 Import 시 name/정의 갱신."
      />
    </>
  );
}
