/**
 * tests/password.test.ts
 * 역할: 임시 비밀번호 생성기·정책 검증(lib/auth) 단위 검증 — 길이·문자클래스·유일성·해시 왕복·정책 하한.
 * 연결: lib/auth(generateTempPassword·assertPasswordPolicy·hashPassword·verifyPassword·PASSWORD_MIN_LEN) / lib/errors
 * ✅할것: 각 클래스(대/소/숫자/기호) 포함, 12자 이상, 매 호출 상이, 해시≠평문. 정책 미달 400.
 * ⛔말것: 특정 평문 스냅샷을 테스트에 하드코딩 금지(난수 특성만 검증).
 * 최근변경: 2026-07-16 Phase 11b 최초 작성.
 */
import { describe, it, expect } from "vitest";
import {
  generateTempPassword,
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
  PASSWORD_MIN_LEN,
} from "@/lib/auth";
import { ValidationError } from "@/lib/errors";

describe("generateTempPassword", () => {
  it("정책 최소 길이 이상(기본 16자)", () => {
    expect(generateTempPassword().length).toBe(16);
    expect(generateTempPassword(8).length).toBe(PASSWORD_MIN_LEN); // 하한 강제
    expect(generateTempPassword(24).length).toBe(24);
  });

  it("대문자·소문자·숫자·기호를 각각 최소 1자 포함", () => {
    for (let i = 0; i < 50; i++) {
      const pw = generateTempPassword();
      expect(/[A-Z]/.test(pw)).toBe(true);
      expect(/[a-z]/.test(pw)).toBe(true);
      expect(/[0-9]/.test(pw)).toBe(true);
      expect(/[!@#$%^&*?]/.test(pw)).toBe(true);
    }
  });

  it("혼동 문자(0,O,1,l,I)를 포함하지 않음", () => {
    for (let i = 0; i < 50; i++) {
      expect(/[0O1lI]/.test(generateTempPassword())).toBe(false);
    }
  });

  it("매 호출마다 상이(충돌 없음)", () => {
    const set = new Set(Array.from({ length: 200 }, () => generateTempPassword()));
    expect(set.size).toBe(200);
  });

  it("해시하면 평문과 다르고 검증은 통과", async () => {
    const pw = generateTempPassword();
    const hash = await hashPassword(pw);
    expect(hash).not.toContain(pw);
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword(pw, hash)).toBe(true);
  });
});

describe("assertPasswordPolicy", () => {
  it("12자 미만은 ValidationError", () => {
    expect(() => assertPasswordPolicy("short")).toThrow(ValidationError);
    expect(() => assertPasswordPolicy("a".repeat(PASSWORD_MIN_LEN - 1))).toThrow(ValidationError);
  });
  it("12자 이상은 통과", () => {
    expect(() => assertPasswordPolicy("a".repeat(PASSWORD_MIN_LEN))).not.toThrow();
    expect(() => assertPasswordPolicy(generateTempPassword())).not.toThrow();
  });
});
