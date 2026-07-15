/**
 * lib/http.ts
 * 역할: API 응답 envelope({ ok, data | error }) + 예외→응답 매핑 + 라우트 핸들러 래퍼(handle)
 * 연결: 전 API 라우트(app/api 하위 route.ts)가 ok()/handle() 사용 / lib/errors.ts(HttpError) / zod(ZodError→400)
 * ✅할것: 성공은 ok(data,status), 실패는 HttpError/ZodError를 fail()이 표준 형식으로 변환. 미상 오류는 500 INTERNAL(로그)
 * ⛔말것: 라우트에서 NextResponse.json 직접 조립 금지(형식 일관성), 스택·내부 메시지 노출 금지
 * 최근변경: 2026-07-15 Phase 4a 최초 작성
 */
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/lib/errors";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { ok: false, error: { code: err.code, message: err.message, fields: err.fields } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) fields[issue.path.join(".") || "_"] = issue.message;
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "입력값이 유효하지 않습니다", fields } },
      { status: 400 },
    );
  }
  // 예기치 못한 오류 — 서버 로그만 남기고 내부 정보는 감춤
  console.error("[api] unhandled error:", err);
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: "서버 오류가 발생했습니다" } },
    { status: 500 },
  );
}

/** 라우트 핸들러를 감싸 try/catch→fail()를 일괄 적용. */
export function handle(
  fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<NextResponse>,
) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return fail(err);
    }
  };
}
