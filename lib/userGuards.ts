/**
 * lib/userGuards.ts
 * 역할: 사용자 수정(PATCH) 권한 안전 가드(순수 함수) — 자기 역할 상승 차단, 마지막 활성 ADMIN 강등·비활성화 차단
 * 연결: app/api/users/[id]/route.ts(PATCH가 DB 조회값을 넣어 호출) / tests/user-guards.test.ts / lib/errors
 * ✅할것: DB 접근 없이 판정만(라우트가 target 현재상태·활성ADMIN수를 주입). 위반은 명확한 HttpError
 * ⛔말것: 여기서 prisma·세션 조회 금지(순수·테스트 결정성). 역할 위계는 ROLE_RANK 단일 출처
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
import { ForbiddenError, ConflictError } from "@/lib/errors";
import type { Role } from "@/lib/session";

/** 역할 위계 랭크(높을수록 상위). session.ts ROLE_RANK와 동일 정의 — 순수 격리 위해 로컬 보유. */
const ROLE_RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };

export interface PatchIntent {
  role?: Role;
  active?: boolean;
  deptId?: string | null;
}

export interface TargetState {
  role: Role;
  active: boolean;
}

/**
 * 자기 자신의 역할 상승 차단.
 * 대상이 본인(actorUserId===targetUserId)이고, 새 역할 랭크가 현재 역할보다 높으면 403.
 * (동일·하향은 허용 — 본인 강등/유지는 막지 않음)
 */
export function assertNoSelfEscalation(
  actorUserId: string | null,
  targetUserId: string,
  currentRole: Role,
  intent: PatchIntent,
): void {
  if (intent.role === undefined) return;
  if (!actorUserId || actorUserId !== targetUserId) return;
  if (ROLE_RANK[intent.role] > ROLE_RANK[currentRole]) {
    throw new ForbiddenError("본인의 역할을 상승시킬 수 없습니다");
  }
}

/**
 * 마지막 활성 ADMIN 보호.
 * 대상이 현재 활성 ADMIN이고, 이 수정이 관리자격을 제거(ADMIN→다른역할 강등 또는 active=false)하며
 * 조직에 활성 ADMIN이 1명뿐이면 409 — 조직이 관리자 0명이 되는 것을 막는다.
 * @param activeAdminCount 대상 포함 현재 org의 활성 ADMIN 총원
 */
export function assertNotLastActiveAdmin(
  target: TargetState,
  intent: PatchIntent,
  activeAdminCount: number,
): void {
  const targetIsActiveAdmin = target.role === "ADMIN" && target.active;
  if (!targetIsActiveAdmin) return;

  const demoting = intent.role !== undefined && intent.role !== "ADMIN";
  const deactivating = intent.active === false;
  if (!demoting && !deactivating) return; // 관리자격 유지 → 무관

  if (activeAdminCount <= 1) {
    throw new ConflictError("마지막 활성 ADMIN은 강등·비활성화할 수 없습니다");
  }
}
