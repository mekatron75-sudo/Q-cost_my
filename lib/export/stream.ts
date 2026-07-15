/**
 * lib/export/stream.ts — xlsx 바이트 → HTTP 다운로드 응답(한글 파일명 UTF-8)
 * 역할: Export 라우트 공용 Response 조립(Content-Type·Content-Disposition)
 * 연결: 각 Export 라우트(app/api 하위 export/route.ts)
 * ✅할것: filename*은 UTF-8 인코딩, ASCII 폴백 filename 병기
 * ⛔말것: 여기서 조회·계산 금지(바이트만 받음)
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
export function xlsxResponse(bytes: Uint8Array, filename: string, asciiFallback = "export.xlsx"): Response {
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
