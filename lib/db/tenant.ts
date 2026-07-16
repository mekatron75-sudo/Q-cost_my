/**
 * lib/db/tenant.ts
 * 역할: 테넌트 격리·쓰기 가드 헬퍼 — 마감월 잠금(423), 부서 쓰기 제한(EDITOR 자기부서), AuditLog 기록, org 소속 검증
 * 연결: app/api/cost-entries/**(POST/PATCH/DELETE·import) / lib/session.ts(Session) / lib/errors.ts
 * ✅할것: 모든 쓰기 전에 assertMonthOpen·assertDeptWritable 호출. 감사기록은 audit()로. 조회는 항상 orgId 조건
 * ⛔말것: 여기서 계산값 저장 금지. 세션 orgId를 우회한 조회 금지. 트랜잭션 밖에서 감사만 남기는 부분성공 금지(호출부가 tx 전달)
 * 최근변경: 2026-07-15 Phase 4a 최초 작성
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { Session } from "@/lib/session";
import { ForbiddenError, MonthLockedError, NotFoundError } from "@/lib/errors";

/** Prisma 트랜잭션 클라이언트 또는 전역 클라이언트 어느 쪽이든 받는다. */
type Db = PrismaClient | Prisma.TransactionClient;

/** 대상 (plantId, yearMonth)가 마감돼 있으면 423. 쓰기(생성/수정/삭제) 전 필수. */
export async function assertMonthOpen(
  orgId: string,
  plantId: string,
  yearMonth: string,
  db: Db = prisma,
): Promise<void> {
  const closed = await db.monthClose.findFirst({
    where: { orgId, plantId, yearMonth },
    select: { id: true },
  });
  if (closed) throw new MonthLockedError(yearMonth);
}

/**
 * EDITOR는 자기 부서(session.deptId)만 쓰기 가능. MANAGER 이상은 전체.
 * (역할 하한 검사는 requireRole가 별도 수행 — 여기선 부서 범위만 판정)
 */
export function assertDeptWritable(session: Session, deptId: string): void {
  if (session.role === "EDITOR") {
    if (!session.deptId || session.deptId !== deptId) {
      throw new ForbiddenError("EDITOR는 자기 부서 데이터만 편집할 수 있습니다");
    }
  }
}

/** id가 해당 org 소속인지 확인(타 테넌트 id는 404로 위장 — 존재 노출 방지). */
export async function assertPlantInOrg(orgId: string, plantId: string, db: Db = prisma) {
  const p = await db.plant.findFirst({ where: { id: plantId, orgId }, select: { id: true } });
  if (!p) throw new NotFoundError("공장을 찾을 수 없습니다");
}
export async function assertDeptInOrg(orgId: string, deptId: string, db: Db = prisma) {
  const d = await db.department.findFirst({ where: { id: deptId, orgId }, select: { id: true } });
  if (!d) throw new NotFoundError("부서를 찾을 수 없습니다");
}
/** codeId가 org 소속이면 category 반환(원장 집계에 필요). 아니면 404. */
export async function getCodeCategory(orgId: string, codeId: string, db: Db = prisma) {
  const c = await db.qcostCode.findFirst({
    where: { id: codeId, orgId },
    select: { category: true },
  });
  if (!c) throw new NotFoundError("Q-cost 코드를 찾을 수 없습니다");
  return c.category;
}

/** 감사 로그 1건. 쓰기와 같은 트랜잭션(db)으로 호출해 원자성 유지. */
export async function audit(
  db: Db,
  entry: {
    orgId: string;
    userId: string | null;
    action: "CREATE" | "UPDATE" | "DELETE" | "IMPORT" | "EXPORT" | "CLOSE" | "REOPEN";
    table: string;
    targetId?: string | null;
    diff?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await db.auditLog.create({
    data: {
      orgId: entry.orgId,
      userId: entry.userId,
      action: entry.action,
      table_: entry.table,
      targetId: entry.targetId ?? null,
      diff: entry.diff,
    },
  });
}
