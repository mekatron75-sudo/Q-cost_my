/**
 * app/(main)/cost/page.tsx  — 화면 cost(품질비용 입력)
 * 역할: 세션 plantId·role·deptId + 해당 공장 마감월 목록을 인라인 편집 그리드(CostScreen)에 주입
 * 연결: lib/session(plantId·role·deptId) / lib/prisma(MonthClose) / components/cost/CostScreen / 13_ProjectMap(cost=EDITOR)
 * ✅할것: 얇은 서버 래퍼(권한·마감월 주입). 마감월은 orgId+plantId 스코프로 직접 조회(삭제 버튼 사전 차단용)
 * ⛔말것: 목업·계산 재구현 금지. 마감 API(MANAGER 전용) 대신 페이지에서 직접 조회(EDITOR도 필요)
 * 최근변경: 2026-07-16 삭제 권한·마감월 게이팅용 role·deptId·closedMonths 주입
 */
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import CostScreen from "@/components/cost/CostScreen";

export default async function CostPage() {
  const session = await getSession();
  const plantId = session.plantId ?? "";
  const closedMonths = plantId
    ? (
        await prisma.monthClose.findMany({
          where: { orgId: session.orgId, plantId },
          select: { yearMonth: true },
        })
      ).map((c) => c.yearMonth)
    : [];
  return (
    <CostScreen plantId={plantId} role={session.role} deptId={session.deptId} closedMonths={closedMonths} />
  );
}
