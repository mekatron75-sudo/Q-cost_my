/**
 * lib/errors.ts
 * 역할: API 표준 에러(HTTP 상태·error.code) — 순수 모듈(next 의존 없음, 라우트·세션·테스트 공용)
 * 연결: lib/http.ts(응답 매핑) / lib/session.ts(requireRole) / lib/db/tenant.ts(마감가드) / app/api/**
 * ✅할것: 던질 때 code는 API명세 §7 표와 일치, 사용자 메시지는 한국어. 필드 오류는 fields에
 * ⛔말것: 여기서 next/prisma import 금지(순환·테스트 격리). 상태코드 임의 신설 금지(표에 있는 것만)
 * 최근변경: 2026-07-15 Phase 4a 최초 작성
 */

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "PASSWORD_CHANGE_REQUIRED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "MONTH_LOCKED"
  | "IMPORT_REJECTED"
  | "INTERNAL";

export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;
  constructor(status: number, code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export class ValidationError extends HttpError {
  constructor(message: string, fields?: Record<string, string>) {
    super(400, "VALIDATION", message, fields);
  }
}
export class UnauthorizedError extends HttpError {
  constructor(message = "인증이 필요합니다") {
    super(401, "UNAUTHORIZED", message);
  }
}
export class ForbiddenError extends HttpError {
  constructor(message = "권한이 부족합니다") {
    super(403, "FORBIDDEN", message);
  }
}
/** 최초 임시 비밀번호 미변경 사용자 — 보호 API 차단(예외: /api/auth/*·/api/users/me/password). */
export class PasswordChangeRequiredError extends HttpError {
  constructor(message = "비밀번호를 먼저 변경해야 합니다") {
    super(403, "PASSWORD_CHANGE_REQUIRED", message);
  }
}
export class NotFoundError extends HttpError {
  constructor(message = "대상을 찾을 수 없습니다") {
    super(404, "NOT_FOUND", message);
  }
}
export class ConflictError extends HttpError {
  constructor(message = "충돌이 발생했습니다") {
    super(409, "CONFLICT", message);
  }
}
export class MonthLockedError extends HttpError {
  constructor(yearMonth: string) {
    super(423, "MONTH_LOCKED", `${yearMonth}월은 마감되어 수정할 수 없습니다`);
  }
}
export class ImportRejectedError extends HttpError {
  constructor(message: string, fields?: Record<string, string>) {
    super(422, "IMPORT_REJECTED", message, fields);
  }
}
