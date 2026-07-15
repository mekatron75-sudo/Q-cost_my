/**
 * app/api/close/route.ts  — 월마감 상태·마감 (close 화면)
 * 역할: GET(MANAGER, 지정 연도 12개월 마감상태) / POST(MANAGER, 지정 월 마감, 이미 마감이면 409). AuditLog CLOSE
 * 연결: lib/zod/close / lib/db/tenant(assertPlantInOrg·audit) / DB구성 MonthClose(@@unique plantId,yearMonth)
 * ✅할것: 조회·쓰기 모두 orgId+plantId, 마감은 MANAGER + 중복 409 + AuditLog(CLOSE)
 * ⛔말것: 스냅샷(계산값) 저장 금지(원장 불변), orgId 바디 신뢰 금지, 스키마 변경 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { CloseCreate } from "@/lib/zod/close";

const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "MANAGER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  await assertPlantInOrg(session.orgId, plantId);
  const yearRaw = url.searchParams.get("year");
  const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
  if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

  const closes = await prisma.monthClose.findMany({
    where: { orgId: session.orgId, plantId, yearMonth: { startsWith: `${year}-` } },
    select: { yearMonth: true, closedAt: true, closedBy: true },
  });
  const byYm = new Map(closes.map((c) => [c.yearMonth, c]));
  const rows = Array.from({ length: 12 }, (_, i) => {
    const key = ym(year, i + 1);
    const c = byYm.get(key);
    return {
      yearMonth: key, month: i + 1,
      closed: !!c,
      closedAt: c?.closedAt ? c.closedAt.toISOString() : null,
      closedBy: c?.closedBy ?? null,
    };
  });
  return ok({ plantId, year, rows });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "MANAGER");
  const body = CloseCreate.parse(await req.json());
  await assertPlantInOrg(session.orgId, body.plantId);

  const existing = await prisma.monthClose.findFirst({
    where: { orgId: session.orgId, plantId: body.plantId, yearMonth: body.yearMonth },
    select: { id: true },
  });
  if (existing) throw new ConflictError(`${body.yearMonth}월은 이미 마감되었습니다`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.monthClose.create({
      data: {
        orgId: session.orgId, plantId: body.plantId, yearMonth: body.yearMonth,
        closedBy: session.userId ?? "system",
      },
      select: { yearMonth: true, closedAt: true, closedBy: true },
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CLOSE",
      table: "MonthClose", diff: { plantId: body.plantId, yearMonth: body.yearMonth },
    });
    return row;
  });
  return ok({
    plantId: body.plantId, yearMonth: created.yearMonth, closed: true,
    closedAt: created.closedAt.toISOString(), closedBy: created.closedBy,
  }, 201);
});
