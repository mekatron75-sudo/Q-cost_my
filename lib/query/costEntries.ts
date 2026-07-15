/**
 * lib/query/costEntries.ts — 원장 직렬화 조회(리포트 Top·건별 시트 공용)
 * 역할: (orgId,plantId,yearMonth) CostEntry를 계산필드 포함 직렬화로 로드. 발생일순
 * 연결: app/api/report/monthly(+export) / lib/serialize/costEntry / DB구성 CostEntry
 * ✅할것: 조회 orgId+plantId(+yearMonth) 조건, COST_ENTRY_SELECT 사용
 * ⛔말것: 계산값 저장 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { prisma } from "@/lib/prisma";
import { serializeCostEntry, COST_ENTRY_SELECT, type SerializedCostEntry } from "@/lib/serialize/costEntry";

export async function loadMonthEntries(
  orgId: string,
  plantId: string,
  yearMonth: string,
): Promise<SerializedCostEntry[]> {
  const rows = await prisma.costEntry.findMany({
    where: { orgId, plantId, yearMonth },
    select: COST_ENTRY_SELECT,
    orderBy: [{ occurredOn: "asc" }, { id: "asc" }],
  });
  return rows.map(serializeCostEntry);
}
