/**
 * tests/session-guard.test.ts
 * 역할: getSession()·requireRole() 가드 검증(Phase 11c) — 미인증은 환경 무관 401, requireRole의 최초변경 게이트·역할 게이트.
 * 연결: lib/session(getSession·requireRole)·lib/errors. getServerSession은 목킹(미인증 재현).
 * ✅할것: 미인증→UnauthorizedError(dev/prod 무관), mustChangePassword→PasswordChangeRequiredError, 역할미달→ForbiddenError
 * ⛔말것: 고정세션 폴백 가정 금지(제거됨).
 * 최근변경: 2026-07-16 Phase 11c — 폴백 제거(환경 무관 401) + requireRole 게이트 단위 검증 추가.
 */
import { describe, it, expect, vi, afterEach } from "vitest";

// 미인증 상황 재현: getServerSession이 항상 null 반환
vi.mock("next-auth", () => ({ getServerSession: vi.fn(async () => null) }));

import { getSession, requireRole, type Session } from "@/lib/session";
import { UnauthorizedError, ForbiddenError, PasswordChangeRequiredError } from "@/lib/errors";

const baseSession = (over: Partial<Session> = {}): Session => ({
  userId: "u1", orgId: "org1", plantId: "p1", deptId: null, role: "ADMIN", mustChangePassword: false, ...over,
});

describe("getSession 미인증 가드", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("미인증 → UnauthorizedError (개발)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(getSession()).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("미인증 → UnauthorizedError (production) — 폴백 제거로 환경 무관", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(getSession()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});

describe("requireRole 게이트", () => {
  it("mustChangePassword=true → PasswordChangeRequiredError (역할 충분해도 차단)", () => {
    expect(() => requireRole(baseSession({ mustChangePassword: true }), "VIEWER")).toThrow(PasswordChangeRequiredError);
  });
  it("역할 미달 → ForbiddenError", () => {
    expect(() => requireRole(baseSession({ role: "VIEWER" }), "ADMIN")).toThrow(ForbiddenError);
  });
  it("역할 충분 + 변경완료 → 통과", () => {
    expect(() => requireRole(baseSession({ role: "MANAGER" }), "VIEWER")).not.toThrow();
    expect(() => requireRole(baseSession({ role: "ADMIN" }), "ADMIN")).not.toThrow();
  });
});
