/**
 * app/api/import/route.ts
 * 역할: POST /api/import (★핵심) — multipart(file+mapping) → lib/importer.runImport → 결과 요약
 * 연결: MappingModal(화면3) ← 이 API ← lib/importer.ts → SalesRecord/ImportLog
 * ✅할것: 20MB 초과 413, 빈 파일·필수 매핑 누락 400, 개별 행 실패는 결과에 failDetail로
 * ⛔말것: 파싱·검증·계산 로직 여기에 두지 말 것(importer/excel/calc 위임)
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { runImport, ImportError } from "@/lib/importer";
import type { ColumnMapping } from "@/lib/fields";
import { COMPANY_ID, apiError, internalError } from "@/lib/api";

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    const mappingRaw = form.get("mapping");

    if (!(file instanceof File)) return apiError("VALIDATION", "file이 필요합니다.");
    if (file.size > MAX_FILE_SIZE)
      return apiError("FILE_TOO_LARGE", "파일이 20MB를 초과합니다.");
    if (typeof mappingRaw !== "string" || !mappingRaw)
      return apiError("VALIDATION", "mapping(JSON)이 필요합니다.");

    let mapping: ColumnMapping;
    try {
      mapping = JSON.parse(mappingRaw) as ColumnMapping;
    } catch {
      return apiError("VALIDATION", "mapping JSON 형식 오류");
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const result = await runImport(COMPANY_ID, file.name, buf, mapping);
    return NextResponse.json(result);
  } catch (e: unknown) {
    if (e instanceof ImportError)
      return apiError(e.code === "FILE_TOO_LARGE" ? "FILE_TOO_LARGE" : "VALIDATION", e.message);
    return internalError(e);
  }
}
