/**
 * app/api/export/route.ts
 * 역할: GET /api/export — DB 조회(필터 반영)→xlsx 스트림. 표준 15컬럼(한글명)+extraFields 복원
 * 연결: ActionBar Export 버튼(화면1·2) ← 이 API ← lib/exporter.ts + lib/excel.ts(buildWorkbook)
 * ✅할것: 반드시 DB 조회 결과로 생성, filename* UTF-8 인코딩(한글 안전)
 * ⛔말것: 클라이언트 테이블 상태로 Export 금지(왕복 무결성 보장 불가)
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { fetchExportRows } from "@/lib/exporter";
import { buildWorkbook } from "@/lib/excel";
import { COMPANY_ID, internalError, parseChoiceParam, parseYearParam } from "@/lib/api";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { rows, extraKeys } = await fetchExportRows(COMPANY_ID, {
      year: parseYearParam(sp.get("year")),
      region: parseChoiceParam(sp.get("region")),
      category: parseChoiceParam(sp.get("category")),
      search: sp.get("search")?.trim() || undefined,
    });

    const buf = buildWorkbook(rows, extraKeys);
    const today = new Date();
    const ymd = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("");
    const filename = `KPI_영업매출_${ymd}.xlsx`;

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="KPI_export_${ymd}.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (e: unknown) {
    return internalError(e);
  }
}
