/**
 * app/api/codes/export/route.ts  — Q-cost 체계(코드) Export (VIEWER)
 * 역할: QcostCode 조회 → 단일 시트 xlsx(체계(참조) 원본 컬럼: 분류/Code/항목/정의/산출식/주기/담당)
 * 연결: lib/export/masterExport(buildCodesWorkbook)·stream(xlsxResponse) / lib/serialize/code(sortCodes) / DB구성 QcostCode
 * ✅할것: VIEWER 이상, orgId 스코프, 정렬(sortCodes), CONFIDENTIAL 없음, 파일명 UTF-8
 * ⛔말것: 기밀 아님 — CONFIDENTIAL 표기·AuditLog 금지(rates와 구분)
 * 최근변경: 2026-07-16 Phase 12a 최초 작성
 */
import { fail } from "@/lib/http";
import { getSession, requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { sortCodes } from "@/lib/serialize/code";
import { buildCodesWorkbook } from "@/lib/export/masterExport";
import { xlsxResponse } from "@/lib/export/stream";

function yyyymmdd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

export async function GET() {
  try {
    const session = await getSession();
    requireRole(session, "VIEWER");

    const rows = await prisma.qcostCode.findMany({
      where: { orgId: session.orgId },
      select: { category: true, code: true, name: true, definition: true, formula: true, cycle: true, ownerDept: true },
    });
    const sorted = sortCodes(rows);

    const bytes = buildCodesWorkbook(sorted);
    return xlsxResponse(bytes, `Q-cost체계_${yyyymmdd(new Date())}.xlsx`, "codes.xlsx");
  } catch (err) {
    return fail(err);
  }
}
