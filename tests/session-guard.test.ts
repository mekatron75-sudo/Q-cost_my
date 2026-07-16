/**
 * tests/session-guard.test.ts
 * 역할: getSession() 미인증 처리 가드 검증(Phase 11a 보완) — production은 폴백 금지(401), 개발은 고정세션 폴백 유지.
 * 연결: lib/session.ts(getSession) / lib/errors.ts(UnauthorizedError). getServerSession은 목킹(미인증 상황 재현).
 * ✅할것: production 미인증 → UnauthorizedError. NODE_ENV는 각 케이스 후 원복.
 * ⛔말것: 실제 로그인/DB 의존 금지(미인증 경로만 검증 — production 분기는 DB·headers 접근 전에 throw).
 * 최근변경: 2026-07-16 Phase 11a 보완 — 운영 폴백 우회 차단 테스트 추가.
 */
import { describe, it, expect, vi, afterEach } from "vitest";

// 미인증 상황 재현: getServerSession이 항상 null 반환
vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => null) }));

import { getSession } from "@/lib/session";
import { UnauthorizedError } from "@/lib/errors";

describe("getSession 미인증 가드", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("production + 미인증 → UnauthorizedError(고정세션 폴백 금지)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(getSession()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
