/**
 * app/api/close/[yearMonth]/route.ts  — 월 재오픈 (ADMIN)
 * 역할: DELETE(ADMIN, 마감 해제). 재오픈 사유(reason) 필수 → AuditLog REOPEN.diff 저장. 마감 아님이면 404
 * 연결: lib/zod/close(CloseReopen) / lib/db/tenant(assertPlantInOrg·audit) / DB구성 MonthClose
 * ✅할것: ADMIN만, 사유 필수(감사 추적), 대상은 orgId+plantId+yearMonth로만, AuditLog(REOPEN)
 * ⛔말것: 사유 없는 재오픈 금지, MANAGER 이하 허용 금지(마감은 MANAGER·재오픈은 ADMIN), 스키마 변경 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CloseReopen, yearMonthRe } from "@/lib/zod/close";

export const DELETE = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { yearMonth } = await ctx.params;
  if (!yearMonthRe.test(yearMonth)) throw new ValidationError("yearMonth는 YYYY-MM 형식이어야 합니다");

  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  await assertPlantInOrg(session.orgId, plantId);

  // 재오픈 사유(필수) — 본문 파싱 실패도 사유 누락으로 처리
  let raw: unknown = {};
  try { raw = await req.json(); } catch { throw new ValidationError("재오픈 사유(reason)가 필요합니다"); }
  const { reason } = CloseReopen.parse(raw);

  const target = await prisma.monthClose.findFirst({
    where: { orgId: session.orgId, plantId, yearMonth },
    select: { id: true },
  });
  if (!target) throw new NotFoundError(`${yearMonth}월은 마감 상태가 아닙니다`);

  await prisma.$transaction(async (tx) => {
    await tx.monthClose.delete({ where: { id: target.id } });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "REOPEN",
      table: "MonthClose", targetId: target.id, diff: { plantId, yearMonth, reason },
    });
  });
  return ok({ plantId, yearMonth, reopened: 1, reason });
});
