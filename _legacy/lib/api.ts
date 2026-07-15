/**
 * lib/api.ts
 * 역할: API 공통 헬퍼 — companyId 상수, 표준 에러 응답({error:{code,message}}), 안전한 에러 메시지
 * 연결: 모든 app/api 하위 route.ts
 * ✅할것: 에러 응답은 반드시 apiError 경유(에러 코드 표준 준수)
 * ⛔말것: catch에서 e.message 직접 노출 금지(safeErrorMessage 사용)
 * 최근변경: 2026-07-11 최초 작성
 */
import { NextResponse } from "next/server";

/** 1차: 설치형 단일 회사. 모든 쿼리에 companyId 조건 포함(멀티테넌트 대비) */
export const COMPANY_ID = 1;

export type ApiErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "DUPLICATE"
  | "FILE_TOO_LARGE"
  | "INTERNAL";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  DUPLICATE: 409,
  FILE_TOO_LARGE: 413,
  INTERNAL: 500,
};

export function apiError(code: ApiErrorCode, message: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status: STATUS_BY_CODE[code] }
  );
}

export function safeErrorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return typeof e === "string" ? e : "알 수 없는 오류";
}

/** 500 응답 + 서버 로그 (에러 코드 표준: INTERNAL은 로그 남김) */
export function internalError(e: unknown) {
  console.error("[api] INTERNAL:", e);
  return apiError("INTERNAL", safeErrorMessage(e));
}

/** "all"/빈 값은 undefined, 숫자면 number */
export function parseYearParam(v: string | null): number | undefined {
  if (!v || v === "all") return undefined;
  const n = Number(v);
  return Number.isInteger(n) ? n : undefined;
}

/** "all"/빈 값은 undefined */
export function parseChoiceParam(v: string | null): string | undefined {
  return !v || v === "all" ? undefined : v;
}
