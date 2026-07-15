/**
 * app/(main)/org/page.tsx  — 화면 org(조직 관리)
 * 역할: Phase 3 골격. 주 API /api/plants·/api/departments. ADMIN. 공장·부서 CRUD는 Phase 10
 * 연결: ActionBar / ComingSoon / 13_ProjectMap(org=ADMIN)
 * 최근변경: 2026-07-15 Phase 3 골격 생성
 */
import ActionBar from "@/components/frame/ActionBar";
import ComingSoon from "@/components/frame/ComingSoon";

export default function OrgPage() {
  return (
    <>
      <ActionBar title="조직 관리" sub="운영 › org · ADMIN" help="org">
        <button className="btn primary" disabled>
          💾 저장
        </button>
      </ActionBar>
      <ComingSoon
        screen="org"
        phase="Phase 10"
        role="ADMIN"
        api="/api/plants · /api/departments"
        note="공장(Plant)·부서(Department) 관리 · 부서명은 CostEntry Import 조회 키."
      />
    </>
  );
}
