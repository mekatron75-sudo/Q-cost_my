/**
 * lib/session.ts
 * 역할: 요청 세션 헬퍼(실세션 전용) — 미인증은 환경 무관 401. 공통 가드 requireRole(역할+최초변경 게이트)
 * 연결: 모든 /api 라우트·lib/db/tenant 가 getSession()으로 orgId·role·plantId·deptId·mustChangePassword 획득
 *       / lib/auth(authOptions·loadSessionUser)로 실세션의 권위 사용자 정보를 DB에서 매 요청 조회
 * ✅할것: 모든 쿼리는 session.orgId 조건, 쓰기 전 requireRole(). 실세션은 매 요청 DB 재조회(active·role·부서 즉시 반영)
 * ✅할것: 미인증→401(UnauthorizedError). mustChangePassword→403(PASSWORD_CHANGE_REQUIRED) via requireRole
 * ⛔말것: 개발용 역할 우회 헤더·고정세션 폴백 금지(11c 제거 완료). 세션값을 요청 바디에서 신뢰 금지
 * 최근변경: 2026-07-16 Phase 11c — 고정세션 폴백·debugRole 제거, requireRole에 최초변경 게이트 추가
 */
import { getServerSession } from "next-auth";
import { UnauthorizedError, ForbiddenError, PasswordChangeRequiredError } from "@/lib/errors";
import { authOptions, loadSessionUser } from "@/lib/auth";

/** 역할 위계: ADMIN > MANAGER > EDITOR > VIEWER (API명세 §0) */
export type Role = "ADMIN" | "MANAGER" | "EDITOR" | "VIEWER";

const ROLE_RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };

export interface Session {
  userId: string | null;
  orgId: string;
  /** 기본 활성 공장 — 대부분 화면의 기본 plantId. 화면에서 PlantPicker로 전환 가능. */
  plantId: string | null;
  /** EDITOR의 자기부서 쓰기 제한 판정용. ADMIN/MANAGER는 null 허용. */
  deptId: string | null;
  role: Role;
  /** 최초 임시 비밀번호 미변경 여부 — true면 requireRole이 보호 API를 403으로 차단. */
  mustChangePassword: boolean;
}

/**
 * 요청 세션 조회 — 실제 로그인(NextAuth) 세션 전용.
 * 세션이 있으면 DB에서 현재 사용자 권위 조회(loadSessionUser): 비활성/삭제는 401.
 * 세션이 없으면 환경 무관 UnauthorizedError(401) — 개발용 고정세션 폴백은 제거됨(Phase 11c).
 */
export async function getSession(): Promise<Session> {
  const authed = await getServerSession(authOptions).catch(() => null);
  if (!authed?.user?.id) {
    throw new UnauthorizedError("로그인이 필요합니다");
  }
  return loadSessionUser(authed.user.id);
}

/** 세션 역할이 최소 역할 이상인지. */
export function hasRole(session: Session, min: Role): boolean {
  return ROLE_RANK[session.role] >= ROLE_RANK[min];
}

/**
 * 공통 쓰기/접근 가드. 보호 API는 반드시 getSession() 직후 호출.
 * 1) 최초 비밀번호 미변경(mustChangePassword) → 403 PASSWORD_CHANGE_REQUIRED
 *    (예외 라우트 /api/auth/*·/api/users/me/password 는 requireRole을 호출하지 않으므로 자동 통과)
 * 2) 역할 미달 → 403 FORBIDDEN
 */
export function requireRole(session: Session, min: Role): void {
  if (session.mustChangePassword) {
    throw new PasswordChangeRequiredError();
  }
  if (!hasRole(session, min)) {
    throw new ForbiddenError(`${min} 이상 권한이 필요합니다 (현재 ${session.role})`);
  }
}
