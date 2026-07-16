/**
 * tests/auth.test.ts
 * 역할: 인증 순수 로직 단위 검증(Phase 11a) — bcrypt 해시/검증, authorizeCredentials(비밀번호·active), loadSessionUser(권위·비활성 차단).
 * 연결: lib/auth.ts / lib/errors.ts(UnauthorizedError). DB는 주입 스텁(실 DB 불필요·결정적).
 * ✅할것: 해시·검증 왕복, 잘못된/비활성/미존재 계정 null, 반환에 password/해시 미포함, 비활성 loadSessionUser throw
 * ⛔말것: bcrypt 로직 복제 금지(라이브러리 함수 호출). 실 DB 접근 금지(스텁만).
 * 최근변경: 2026-07-16 Phase 11a 최초 작성.
 */
import { describe, it, expect, beforeAll } from "vitest";
import {
  hashPassword,
  verifyPassword,
  authorizeCredentials,
  loadSessionUser,
} from "@/lib/auth";
import { UnauthorizedError } from "@/lib/errors";
import type { Role } from "@/lib/session";

type UserRow = {
  id: string;
  email: string;
  name: string;
  password: string; // bcrypt hash
  active: boolean;
  orgId: string;
  deptId: string | null;
  role: Role;
  mustChangePassword: boolean;
};

/** authorizeCredentials/loadSessionUser 주입용 결정적 스텁 DB. */
function makeDb(users: UserRow[], plants: { id: string; orgId: string }[]) {
  const db = {
    user: {
      async findUnique(args: unknown) {
        const where = (args as { where: { email?: string; id?: string } }).where;
        if (where.email !== undefined) return users.find((u) => u.email === where.email) ?? null;
        if (where.id !== undefined) return users.find((u) => u.id === where.id) ?? null;
        return null;
      },
    },
    plant: {
      async findFirst(args: unknown) {
        const orgId = (args as { where: { orgId: string } }).where.orgId;
        const found = plants.filter((p) => p.orgId === orgId).sort((a, b) => a.id.localeCompare(b.id))[0];
        return found ? { id: found.id } : null;
      },
    },
  };
  return db as unknown as Parameters<typeof authorizeCredentials>[2];
}

const PLAIN = "S3cure-Temp-Pass!";
let hash: string;

beforeAll(async () => {
  hash = await hashPassword(PLAIN);
});

describe("bcrypt 해시/검증", () => {
  it("해시는 bcrypt 형식($2)이며 평문을 노출하지 않는다", () => {
    expect(hash).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(hash).not.toContain(PLAIN);
  });
  it("올바른 비밀번호는 검증 통과", async () => {
    expect(await verifyPassword(PLAIN, hash)).toBe(true);
  });
  it("틀린 비밀번호·빈 값·불량 해시는 false", async () => {
    expect(await verifyPassword("wrong", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
    expect(await verifyPassword(PLAIN, "")).toBe(false);
    expect(await verifyPassword(PLAIN, "not-a-hash")).toBe(false);
  });
});

describe("authorizeCredentials", () => {
  const rows = (): UserRow[] => [
    { id: "u1", email: "admin@megc.test", name: "관리자", password: hash, active: true, orgId: "org1", deptId: null, role: "ADMIN", mustChangePassword: false },
    { id: "u2", email: "off@megc.test", name: "퇴사자", password: hash, active: false, orgId: "org1", deptId: "d1", role: "EDITOR", mustChangePassword: false },
  ];

  it("유효한 이메일+비밀번호+활성 → 식별정보 반환(해시 미포함)", async () => {
    const db = makeDb(rows(), [{ id: "p1", orgId: "org1" }]);
    const idn = await authorizeCredentials("admin@megc.test", PLAIN, db);
    expect(idn).toEqual({ id: "u1", email: "admin@megc.test", name: "관리자" });
    expect(idn && "password" in idn).toBe(false);
  });

  it("이메일 대소문자·공백 무시(normalize)", async () => {
    const db = makeDb(rows(), []);
    const idn = await authorizeCredentials("  ADMIN@MEGC.TEST  ", PLAIN, db);
    expect(idn?.id).toBe("u1");
  });

  it("틀린 비밀번호 → null", async () => {
    const db = makeDb(rows(), []);
    expect(await authorizeCredentials("admin@megc.test", "nope", db)).toBeNull();
  });

  it("비활성 계정 → null(로그인 차단)", async () => {
    const db = makeDb(rows(), []);
    expect(await authorizeCredentials("off@megc.test", PLAIN, db)).toBeNull();
  });

  it("미존재 이메일 → null", async () => {
    const db = makeDb(rows(), []);
    expect(await authorizeCredentials("ghost@megc.test", PLAIN, db)).toBeNull();
  });

  it("빈 입력 → null", async () => {
    const db = makeDb(rows(), []);
    expect(await authorizeCredentials("", PLAIN, db)).toBeNull();
    expect(await authorizeCredentials("admin@megc.test", "", db)).toBeNull();
  });
});

describe("loadSessionUser (권위 조회·비활성 차단)", () => {
  const rows = (): UserRow[] => [
    { id: "u1", email: "a@x.test", name: "A", password: hash, active: true, orgId: "org1", deptId: "d9", role: "MANAGER", mustChangePassword: false },
    { id: "u2", email: "b@x.test", name: "B", password: hash, active: false, orgId: "org1", deptId: null, role: "ADMIN", mustChangePassword: false },
    { id: "u3", email: "c@x.test", name: "C", password: hash, active: true, orgId: "org1", deptId: null, role: "EDITOR", mustChangePassword: true },
  ];

  it("활성 사용자 → 세션 필드(orgId·plantId·deptId·role·mustChangePassword) 매핑", async () => {
    const db = makeDb(rows(), [{ id: "p1", orgId: "org1" }]);
    const s = await loadSessionUser("u1", db);
    expect(s).toEqual({ userId: "u1", orgId: "org1", plantId: "p1", deptId: "d9", role: "MANAGER", mustChangePassword: false });
  });

  it("mustChangePassword=true 사용자도 세션엔 그대로 실림(게이팅은 requireRole 담당)", async () => {
    const db = makeDb(rows(), [{ id: "p1", orgId: "org1" }]);
    const s = await loadSessionUser("u3", db);
    expect(s.mustChangePassword).toBe(true);
  });

  it("공장 없으면 plantId=null", async () => {
    const db = makeDb(rows(), []);
    const s = await loadSessionUser("u1", db);
    expect(s.plantId).toBeNull();
  });

  it("비활성 사용자 → UnauthorizedError(보호 API 차단)", async () => {
    const db = makeDb(rows(), []);
    await expect(loadSessionUser("u2", db)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("미존재 사용자 → UnauthorizedError", async () => {
    const db = makeDb(rows(), []);
    await expect(loadSessionUser("ghost", db)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
