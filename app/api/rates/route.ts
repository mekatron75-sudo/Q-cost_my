/**
 * app/api/rates/route.ts  — 화면 rate(임률·단가 마스터, 기밀)
 * 역할: GET(MANAGER 이상만, confidential 플래그) / PUT(ADMIN, 코드 단위 upsert). VIEWER·EDITOR는 403
 * 연결: lib/zod/rate / lib/session(requireRole MANAGER) / DB구성 RateItem(@@unique plantId,code)
 * ✅할것: 조회 orgId+plantId, isConfidential은 서버가 항상 true, 쓰기 ADMIN+AuditLog
 * ⛔말것: VIEWER/EDITOR 열람 허용 금지(기밀), 값 목록을 lookup 외 경로로 EDITOR에 노출 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { RatePut } from "@/lib/zod/rate";

const RATE_SELECT = {
  id: true, group: true, code: true, name: true, value: true, unit: true, note: true, isConfidential: true,
} as const;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "MANAGER"); // 기밀 — VIEWER/EDITOR 403
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");

  const rows = await prisma.rateItem.findMany({
    where: { orgId: session.orgId, plantId },
    select: RATE_SELECT,
    orderBy: { code: "asc" },
  });
  const items = rows.map((r) => ({ ...r, value: r.value === null ? null : Number(r.value) }));
  return ok({ plantId, confidential: true, items, count: items.length });
});

export const PUT = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = RatePut.parse(await req.json());
  await assertPlantInOrg(session.orgId, body.plantId);

  const result = await prisma.$transaction(async (tx) => {
    for (const it of body.items) {
      await tx.rateItem.upsert({
        where: { plantId_code: { plantId: body.plantId, code: it.code } },
        update: { group: it.group, name: it.name, value: it.value, unit: it.unit ?? null, note: it.note ?? null, isConfidential: true },
        create: {
          orgId: session.orgId, plantId: body.plantId, group: it.group, code: it.code,
          name: it.name, value: it.value, unit: it.unit ?? null, note: it.note ?? null, isConfidential: true,
        },
      });
    }
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "RateItem", diff: { codes: body.items.map((i) => i.code) },
    });
    return { upserted: body.items.length };
  });

  return ok({ plantId: body.plantId, upserted: result.upserted });
});
