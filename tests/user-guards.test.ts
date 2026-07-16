/**
 * tests/user-guards.test.ts
 * 역할: 사용자 수정 가드(lib/userGuards) 단위 검증 — 자기 역할 상승 차단, 마지막 활성 ADMIN 강등·비활성화 차단.
 * 연결: lib/userGuards / lib/errors(Forbidden·Conflict). 순수 함수 — DB·세션 불필요.
 * ✅할것: 위반 케이스는 throw, 허용 케이스는 통과. 경계(활성ADMIN 1명 vs 2명) 검증.
 * ⛔말것: prisma·세션 모킹 금지(순수 함수만).
 * 최근변경: 2026-07-16 Phase 11b 최초 작성.
 */
import { describe, it, expect } from "vitest";
import { assertNoSelfEscalation, assertNotLastActiveAdmin } from "@/lib/userGuards";
import { ForbiddenError, ConflictError } from "@/lib/errors";

describe("assertNoSelfEscalation (자기 역할 상승 차단)", () => {
  it("본인이 역할을 상승시키면 ForbiddenError", () => {
    expect(() => assertNoSelfEscalation("u1", "u1", "MANAGER", { role: "ADMIN" })).toThrow(ForbiddenError);
    expect(() => assertNoSelfEscalation("u1", "u1", "EDITOR", { role: "MANAGER" })).toThrow(ForbiddenError);
  });
  it("본인이 역할을 유지·하향하는 것은 허용", () => {
    expect(() => assertNoSelfEscalation("u1", "u1", "ADMIN", { role: "ADMIN" })).not.toThrow();
    expect(() => assertNoSelfEscalation("u1", "u1", "ADMIN", { role: "EDITOR" })).not.toThrow();
  });
  it("타인의 역할 상승은 이 가드 대상 아님(허용)", () => {
    expect(() => assertNoSelfEscalation("admin", "u2", "EDITOR", { role: "ADMIN" })).not.toThrow();
  });
  it("역할 필드가 없거나 actor 미상이면 무관(통과)", () => {
    expect(() => assertNoSelfEscalation("u1", "u1", "EDITOR", { active: false })).not.toThrow();
    expect(() => assertNoSelfEscalation(null, "u1", "EDITOR", { role: "ADMIN" })).not.toThrow();
  });
});

describe("assertNotLastActiveAdmin (마지막 활성 ADMIN 보호)", () => {
  const activeAdmin = { role: "ADMIN" as const, active: true };

  it("활성 ADMIN 1명일 때 강등 시도 → ConflictError", () => {
    expect(() => assertNotLastActiveAdmin(activeAdmin, { role: "MANAGER" }, 1)).toThrow(ConflictError);
  });
  it("활성 ADMIN 1명일 때 비활성화 시도 → ConflictError", () => {
    expect(() => assertNotLastActiveAdmin(activeAdmin, { active: false }, 1)).toThrow(ConflictError);
  });
  it("활성 ADMIN 2명 이상이면 강등·비활성화 허용", () => {
    expect(() => assertNotLastActiveAdmin(activeAdmin, { role: "MANAGER" }, 2)).not.toThrow();
    expect(() => assertNotLastActiveAdmin(activeAdmin, { active: false }, 2)).not.toThrow();
  });
  it("관리자격 유지(부서만 변경, 역할 ADMIN 유지)는 1명이어도 허용", () => {
    expect(() => assertNotLastActiveAdmin(activeAdmin, { deptId: "d1" }, 1)).not.toThrow();
    expect(() => assertNotLastActiveAdmin(activeAdmin, { role: "ADMIN", active: true }, 1)).not.toThrow();
  });
  it("대상이 활성 ADMIN이 아니면 무관(통과)", () => {
    expect(() => assertNotLastActiveAdmin({ role: "MANAGER", active: true }, { active: false }, 1)).not.toThrow();
    expect(() => assertNotLastActiveAdmin({ role: "ADMIN", active: false }, { role: "EDITOR" }, 1)).not.toThrow();
  });
});
