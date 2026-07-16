/**
 * lib/auth.ts
 * 역할: NextAuth Credentials 설정 + 비밀번호 해시/검증 + 인증 순수 헬퍼(authorizeCredentials·loadSessionUser)
 * 연결: app/api/auth/[...nextauth]/route.ts(authOptions) / lib/session.ts(getSession가 loadSessionUser로 권위 조회)
 *       / scripts/bootstrap-admin.mjs·tests/auth.test.ts(hashPassword·authorizeCredentials·loadSessionUser 재사용)
 * ✅할것: 비밀번호는 bcrypt 해시만 저장·검증 / 로그인 시 active·bcrypt 검사 / 세션 필드는 매 조회 시 DB에서 권위 확인
 * ⛔말것: 평문·해시를 authorize/세션 반환에 포함 금지(반환은 식별정보만) / orgId는 DB에서만(요청바디 신뢰 금지)
 * 최근변경: 2026-07-16 Phase 11a 최초 작성 — 고정세션→실제 인증 기반
 */
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import type { Role, Session } from "@/lib/session"; // type-only: 런타임 순환 없음(session.ts→auth.ts 단방향)

const BCRYPT_ROUNDS = 10;

/** 비밀번호 최소 길이(정책) — 임시 비밀번호·사용자 변경 공통. */
export const PASSWORD_MIN_LEN = 12;

/** 평문 → bcrypt 해시. 저장 전 유일 경로. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

/** 비밀번호 정책 검증(길이). 미달 시 400. 평문은 메시지·로그에 남기지 않음. */
export function assertPasswordPolicy(plain: string): void {
  if (typeof plain !== "string" || plain.length < PASSWORD_MIN_LEN) {
    throw new ValidationError(`비밀번호는 최소 ${PASSWORD_MIN_LEN}자 이상이어야 합니다`, {
      newPassword: `${PASSWORD_MIN_LEN}자 이상`,
    });
  }
}

// 혼동 문자(0/O, 1/l/I) 제외한 안전 알파벳 — 클래스별 최소 1자 보장.
const TP_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const TP_LOWER = "abcdefghijkmnopqrstuvwxyz";
const TP_DIGIT = "23456789";
const TP_SYMBOL = "!@#$%^&*?";
const TP_ALL = TP_UPPER + TP_LOWER + TP_DIGIT + TP_SYMBOL;

/** CSPRNG로 문자열에서 1자 균등 추출(무편향). */
function pick(chars: string): string {
  return chars[randomInt(chars.length)];
}

/**
 * 보안 난수 임시 비밀번호 생성(기본 16자, 각 클래스 ≥1자).
 * 반환값은 생성 응답에 1회만 노출 — DB·로그·AuditLog에는 절대 저장 금지(해시만 저장).
 */
export function generateTempPassword(length = 16): string {
  const len = Math.max(PASSWORD_MIN_LEN, length);
  const required = [pick(TP_UPPER), pick(TP_LOWER), pick(TP_DIGIT), pick(TP_SYMBOL)];
  const rest: string[] = [];
  for (let i = required.length; i < len; i++) rest.push(pick(TP_ALL));
  const chars = [...required, ...rest];
  // Fisher–Yates 셔플(CSPRNG) — 필수 문자 위치 예측 방지
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** 평문 vs 해시. 형식 불량/미스매치는 false(throw 안 함). */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

/** authorizeCredentials/loadSessionUser 주입용 최소 DB 계약(테스트에서 스텁 대체 가능). */
interface AuthDb {
  user: {
    findUnique(args: unknown): Promise<{
      id: string;
      email: string;
      name: string;
      password: string;
      active: boolean;
      orgId: string;
      deptId: string | null;
      role: Role;
      mustChangePassword: boolean;
    } | null>;
  };
  plant: {
    findFirst(args: unknown): Promise<{ id: string } | null>;
  };
}

/** 로그인 식별정보(비밀번호·해시 미포함). authorize 실패 시 null. */
export interface Identity {
  id: string;
  email: string;
  name: string;
}

/**
 * 이메일+비밀번호 검증. 성공 시 식별정보만 반환(해시 절대 미포함).
 * 실패(미존재·비활성·비밀번호 불일치)는 이유를 구분하지 않고 null — 계정 존재/상태 노출 방지.
 */
export async function authorizeCredentials(
  email: string,
  password: string,
  db: AuthDb = prisma as unknown as AuthDb,
): Promise<Identity | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !password) return null;
  const user = await db.user.findUnique({
    where: { email: normalized },
    select: { id: true, email: true, name: true, password: true, active: true },
  });
  if (!user) return null;
  if (!user.active) return null; // 비활성 계정 로그인 차단
  const okPw = await verifyPassword(password, user.password);
  if (!okPw) return null;
  return { id: user.id, email: user.email, name: user.name };
}

/**
 * userId로 현재 사용자의 권위 세션 필드를 DB에서 재조회.
 * getSession이 매 요청 호출 → role·부서·활성 변경이 다음 요청부터 즉시 반영.
 * 비활성/삭제 사용자는 UnauthorizedError(보호 API 401·세션 무효화 효과).
 * plantId는 사용자 소속 org의 기본(첫) 공장 — 단일 plant 정책(Phase 11a).
 */
export async function loadSessionUser(
  userId: string,
  db: AuthDb = prisma as unknown as AuthDb,
): Promise<Session> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, orgId: true, deptId: true, role: true, active: true, mustChangePassword: true },
  } as unknown as Parameters<AuthDb["user"]["findUnique"]>[0]);
  if (!user || !user.active) {
    throw new UnauthorizedError("세션이 유효하지 않습니다");
  }
  const plant = await db.plant.findFirst({
    where: { orgId: user.orgId },
    orderBy: { name: "asc" },
    select: { id: true },
  });
  return {
    userId: user.id,
    orgId: user.orgId,
    plantId: plant?.id ?? null,
    deptId: user.deptId,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

/**
 * NextAuth Credentials 설정. 세션=JWT, 미인증은 라우트가 401 처리(11c 전환).
 * signIn 페이지 경로는 11b에서 화면 추가 예정(경로만 선지정).
 */
export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "이메일", type: "email" },
        password: { label: "비밀번호", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email ?? "";
        const password = credentials?.password ?? "";
        const identity = await authorizeCredentials(email, password);
        if (!identity) return null;
        // 권위 필드(orgId·plantId·deptId·role) 주입 — 비활성이면 loadSessionUser가 throw
        const s = await loadSessionUser(identity.id);
        return {
          id: identity.id,
          email: identity.email,
          name: identity.name,
          orgId: s.orgId,
          plantId: s.plantId,
          deptId: s.deptId,
          role: s.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.orgId = user.orgId;
        token.plantId = user.plantId;
        token.deptId = user.deptId;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid;
        session.user.orgId = token.orgId;
        session.user.plantId = token.plantId;
        session.user.deptId = token.deptId;
        session.user.role = token.role;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
