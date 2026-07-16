/**
 * lib/session.ts
 * 역할: 요청 세션 헬퍼 — 실제 로그인 세션 우선, 미인증 시 고정(개발) 세션 폴백. Phase 11c에서 폴백·debug헤더 제거(미인증=401).
 * 연결: 모든 /api 라우트·lib/db/tenant.ts 가 getSession()으로 orgId·role·plantId·deptId 획득 (테넌트 격리 강제)
 *       / lib/auth.ts(authOptions·loadSessionUser)로 실제 세션의 권위 사용자 정보를 DB에서 조회
 * ✅할것: 모든 쿼리는 session.orgId 조건 포함(멀티테넌트), 쓰기 전 requireRole()로 권한 확인
 * ✅할것: 실제 세션은 매 요청 DB 재조회(active·role·부서·테넌트 즉시 반영, 비활성 차단). 함수명·시그니처 불변
 * ⛔말것: 세션값을 요청 바디에서 신뢰 금지(orgId는 항상 세션에서 주입), 여기에 목업 도메인 데이터 금지
 * 최근변경: 2026-07-16 Phase 11a — 실제 세션 우선 + 미인증시 production=401·개발=고정세션 폴백(11c 폴백 제거)
 */
import { headers } from "next/headers";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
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
}

/**
 * 요청 세션 조회.
 * 1) 실제 로그인(NextAuth) 세션이 있으면 → DB에서 현재 사용자 권위 조회(loadSessionUser).
 *    비활성/삭제 사용자면 UnauthorizedError → 보호 API 401(기존 세션 접근 차단).
 * 2) 미인증 + production → UnauthorizedError(401). 운영에서 고정세션(role=ADMIN) 폴백 금지(권한 우회 차단).
 * 3) 미인증 + 개발/테스트 → 고정(개발) 세션 폴백 — 기존 31개 API 무중단 유지. Phase 11c에서 제거.
 * 함수명·반환형(Promise<Session>) 불변 — 호출부 수정 불필요.
 */
export async function getSession(): Promise<Session> {
  const authed = await getServerSession(authOptions).catch(() => null);
  if (authed?.user?.id) {
    return loadSessionUser(authed.user.id);
  }
  if (process.env.NODE_ENV === "production") {
    // 운영에서는 미인증 폴백 금지 — 로그인 세션이 없으면 무조건 401
    throw new UnauthorizedError("로그인이 필요합니다");
  }
  return fixedDevSession();
}

/**
 * 고정(개발) 세션. 시드된 첫 Organization/Plant를 조회해 orgId·plantId를 채운다.
 * DB가 비어있으면 orgId="seed-pending"로 폴백. Phase 11c에서 이 폴백과 debugRole을 제거한다.
 */
async function fixedDevSession(): Promise<Session> {
  try {
    // Organization 모델은 Phase 1 스키마 교체 후 존재. 그 전까지 forward-ref 캐스트로 컴파일 유지.
    // Phase 1 이후 실제 시드 org를 조회 → orgId·plantId 자동 반영(호출부 수정 불필요).
    const db = prisma as unknown as {
      organization?: {
        findFirst(args: unknown): Promise<{ id: string; plants: { id: string }[] } | null>;
      };
    };
    const org = await db.organization?.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true, plants: { orderBy: { name: "asc" }, take: 1, select: { id: true } } },
    });
    return {
      userId: null,
      orgId: org?.id ?? "seed-pending",
      plantId: org?.plants[0]?.id ?? null,
      deptId: null,
      role: await debugRole(),
    };
  } catch {
    // 스키마 교체(Phase 1) 진행 중 등 조회 불가 시 안전 폴백
    return { userId: null, orgId: "seed-pending", plantId: null, deptId: null, role: await debugRole() };
  }
}

/**
 * 고정세션 기본 역할 = ADMIN. 단, **개발 환경 한정**으로 헤더 x-qcost-debug-role 로 역할을 낮춰
 * 역할 가드(403)를 실측 검증할 수 있게 한다. Phase 11에서 NextAuth 도입 시 이 함수는 제거된다.
 */
async function debugRole(): Promise<Role> {
  if (process.env.NODE_ENV === "production") return "ADMIN";
  try {
    const dbg = (await headers()).get("x-qcost-debug-role");
    if (dbg && dbg in ROLE_RANK) return dbg as Role;
  } catch {
    /* headers() 불가 컨텍스트 — 기본 ADMIN */
  }
  return "ADMIN";
}

/** 세션 역할이 최소 역할 이상인지. API 라우트에서 쓰기 전 가드. */
export function hasRole(session: Session, min: Role): boolean {
  return ROLE_RANK[session.role] >= ROLE_RANK[min];
}

/** 미달 시 throw — lib/http.fail()이 403 FORBIDDEN 응답으로 변환. */
export function requireRole(session: Session, min: Role): void {
  if (!hasRole(session, min)) {
    throw new ForbiddenError(`${min} 이상 권한이 필요합니다 (현재 ${session.role})`);
  }
}
