/**
 * app/api/rates/export/route.ts  — 임률·단가 Export (ADMIN 전용, 기밀)
 * 역할: RateItem 조회 → 2시트 xlsx(기준표·공정별 용기단가, CONFIDENTIAL). AuditLog EXPORT/RateItem(파일명·건수만)
 * 연결: lib/export/masterExport(buildRatesWorkbook)·stream(xlsxResponse) / lib/db/tenant(assertPlantInOrg·audit) / DB구성 RateItem
 * ✅할것: ADMIN 미달 403, orgId+plantId 스코프, 파일명 임률단가_{공장명}_{YYYYMMDD}.xlsx(UTF-8)
 * ⛔말것: 값을 AuditLog diff에 저장 금지(파일명·건수만), 비ADMIN 접근 허용 금지
 * 최근변경: 2026-07-16 Phase 12a 최초 작성
 */
import { fail } from "@/lib/http";
import { ValidationError, NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { buildRatesWorkbook } from "@/lib/export/masterExport";
import { xlsxResponse } from "@/lib/export/stream";

function yyyymmdd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "ADMIN"); // 기밀 Export — ADMIN 전용

    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    await assertPlantInOrg(session.orgId, plantId);

    const plant = await prisma.plant.findFirst({
      where: { id: plantId, orgId: session.orgId },
      select: { name: true },
    });
    if (!plant) throw new NotFoundError("공장을 찾을 수 없습니다");

    const rows = await prisma.rateItem.findMany({
      where: { orgId: session.orgId, plantId },
      select: { group: true, code: true, name: true, value: true, unit: true, note: true },
      orderBy: { code: "asc" },
    });
    const items = rows.map((r) => ({
      group: r.group as "S" | "CONTAINER",
      code: r.code,
      name: r.name,
      value: r.value === null ? null : Number(r.value),
      unit: r.unit,
      note: r.note,
    }));

    const bytes = buildRatesWorkbook(items);
    const filename = `임률단가_${plant.name}_${yyyymmdd(new Date())}.xlsx`;

    // 감사: 파일명·건수만(값 미저장)
    await audit(prisma, {
      orgId: session.orgId,
      userId: session.userId,
      action: "EXPORT",
      table: "RateItem",
      diff: { filename, count: items.length },
    });

    return xlsxResponse(bytes, filename, "rates.xlsx");
  } catch (err) {
    return fail(err);
  }
}
