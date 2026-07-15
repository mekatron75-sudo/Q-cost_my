/**
 * app/(main)/user/page.tsx  — 화면 user(사용자·권한)
 * 역할: Phase 3 골격. 주 API /api/users. ADMIN. 역할(ADMIN>MANAGER>EDITOR>VIEWER) 관리는 Phase 10
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(user=ADMIN)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function UserPage() {
  return (
    <>
      <ActionBar title="사용자·권한" sub="운영 › user · ADMIN" help="user">
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="user"
        phase="Phase 10"
        role="ADMIN"
        api="/api/users"
        note="사용자·역할 관리 · ADMIN(전체) › MANAGER(집계·마감·기밀) › EDITOR(자기부서 입력) › VIEWER(조회)."
      />
    </>
  );
}
