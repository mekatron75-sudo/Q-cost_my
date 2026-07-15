/**
 * lib/session.ts
 * 역할: 고정(목) 세션 헬퍼 — Phase 0~10 동안 인증 없이 테넌트/권한 컨텍스트를 제공. Phase 11에서 NextAuth로 교체.
 * 연결: 모든 /api 라우트·lib/db/tenant.ts 가 getSession()으로 orgId·role·plantId·deptId 획득 (테넌트 격리 강제)
 * ✅할것: 모든 쿼리는 session.orgId 조건 포함(멀티테넌트 대비), 쓰기 전 requireRole()로 권한 확인
 * ✅할것: Phase 11에서 이 파일의 getSession() 본문만 NextAuth getServerSession으로 교체 — 호출부 시그니처 유지
 * ⛔말것: 세션값을 요청 바디에서 신뢰 금지(orgId는 항상 세션에서 주입), 여기에 목업 도메인 데이터 금지
 * 최근변경: 2026-07-15 Phase 0 최초 작성 — 고정 세션(orgId=seed org, role=ADMIN)
 */
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ForbiddenError } from "@/lib/errors";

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
 * 고정 세션. 시드된 첫 Organization/Plant를 조회해 orgId·plantId를 채운다.
 * DB가 비어있으면(마이그레이션 전) orgId="seed-pending"로 폴백 — Phase 1 이후 정상 값.
 * Phase 11: 이 함수 본문을 NextAuth 세션 조회로 교체.
 */
export async function getSession(): Promise<Session> {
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
