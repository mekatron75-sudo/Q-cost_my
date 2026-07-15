/**
 * app/api/sales/export/route.ts  — 매출 Export (VIEWER)
 * 역할: 연도 매출 조회→12개월(누적·전월대비 계산 포함) xlsx 스트림
 * 연결: app/api/sales/route(loadSalesYear) / SheetJS / DB구성 MonthlySales
 * ✅할것: 조회는 orgId+plantId+year, 계산열 표시용 포함, 한글 파일명 UTF-8
 * ⛔말것: 목업/전체테넌트 조회 금지, 계산값 DB 저장 금지
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import * as XLSX from "xlsx";
import { fail } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadSalesYear } from "@/app/api/sales/route";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    requireRole(session, "VIEWER");
    const url = new URL(req.url);
    const plantId = url.searchParams.get("plantId") ?? session.plantId;
    if (!plantId) throw new ValidationError("plantId가 필요합니다");
    const yearRaw = url.searchParams.get("year");
    const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
    if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

    const months = await loadSalesYear(session.orgId, plantId, year);
    const records = months.map((m) => ({
      "월": `${m.month}월`,
      "매출액(천원)": m.amount,
      "누적매출액(천원)": m.cumulative,
      "전월대비(%)": m.momPercent,
    }));
    const ws = XLSX.utils.json_to_sheet(records, {
      header: ["월", "매출액(천원)", "누적매출액(천원)", "전월대비(%)"],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "매출");
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;

    const filename = `매출_${year}.xlsx`;
    return new Response(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sales.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
