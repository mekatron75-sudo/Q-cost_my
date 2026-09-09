/**
 * app/api/partners/route.ts  — 화면 partner(협력사·고객사 마스터)
 * 역할: GET(협력사·고객사 목록) / POST(ADMIN 신규 등록, 중복 409)
 * 연결: lib/zod/partner / DB Partner(@@unique orgId,code)
 * ✅할것: 조회 orgId 조건, 생성은 ADMIN + 중복코드 409 + AuditLog
 * ⛔말것: orgId 바디 신뢰 금지, code 중복 무시 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { PartnerCreate } from "@/lib/zod/partner";

const PARTNER_SELECT = {
  id: true, code: true, name: true, type: true, bizNo: true, contact: true, active: true,
} as const;

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const rows = await prisma.partner.findMany({
    where: { orgId: session.orgId },
    select: PARTNER_SELECT,
    orderBy: { code: "asc" },
  });
  return ok({ partners: rows, count: rows.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = PartnerCreate.parse(await req.json());

  const dup = await prisma.partner.findFirst({
    where: { orgId: session.orgId, code: body.code },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 협력사 코드입니다: ${body.code}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.partner.create({
      data: {
        orgId: session.orgId,
        code: body.code,
        name: body.name,
        type: body.type,
        bizNo: body.bizNo ?? null,
        contact: body.contact ?? null,
      },
      select: PARTNER_SELECT,
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "Partner", targetId: row.id, diff: { code: body.code },
    });
    return row;
  });

  return ok(created, 201);
});
