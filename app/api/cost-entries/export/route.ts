/**
 * app/api/cost-entries/export/route.ts  — 화면 cost의 엑셀 Export
 * 역할: DB 조회(필터)→직렬화(인건비·합계 계산)→xlsx 스트림. 파일명 품질비용_{YYYYMM|전체}_{부서|전체}.xlsx
 * 연결: lib/serialize/costEntry(COST_ENTRY_SELECT·계산) / lib/export/costExport(워크북) / lib/session
 * ✅할것: 조회는 orgId+plantId 조건, 계산열은 표시용(저장값 아님), 한글 파일명 UTF-8(filename*) 인코딩
 * ⛔말것: 목업/전체테넌트 조회 금지, 계산값 DB 저장 금지
 * 최근변경: 2026-07-15 Phase 4b 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { serializeCostEntry, COST_ENTRY_SELECT } from "@/lib/serialize/costEntry";
import { buildCostWorkbook } from "@/lib/export/costExport";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "VIEWER");

    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    const yearMonth = url.searchParams.get("yearMonth") ?? undefined;
    const deptId = url.searchParams.get("deptId") ?? undefined;

    const entries = await prisma.costEntry.findMany({
      where: {
        orgId: session.orgId,
        plantId,
        ...(yearMonth ? { yearMonth } : {}),
        ...(deptId ? { deptId } : {}),
      },
      select: COST_ENTRY_SELECT,
      orderBy: [{ occurredOn: "asc" }, { id: "asc" }],
    });

    const rows = entries.map(serializeCostEntry);
    const bytes = buildCostWorkbook(rows);

    const deptLabel = deptId ? (rows[0]?.deptName ?? deptId) : "전체";
    const ymLabel = yearMonth ? yearMonth.replace("-", "") : "전체";
    const filename = `품질비용_${ymLabel}_${deptLabel}.xlsx`;

    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cost.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
