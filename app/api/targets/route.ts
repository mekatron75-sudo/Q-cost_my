/**
 * app/api/targets/route.ts  — 화면 target(연간 목표)
 * 역할: GET(목표 + 분류별 환산 목표금액·비율합 계산) / PUT(ADMIN upsert, 비율합≠1% 경고·저장은 허용)
 * 연결: lib/zod/target / lib/calc/formulas(targetAmounts·targetTotalRatioPct) / DB구성 AnnualTarget
 * ✅할것: 목표금액=목표매출×비율은 GET 계산(저장 안 함), 비율합 경고 플래그 반환, 쓰기는 ADMIN+AuditLog
 * ⛔말것: 목표금액(계산값) 저장 금지, 비율합 강제 거부 금지(경고만), orgId 바디 신뢰 금지
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { TargetPut } from "@/lib/zod/target";
import { targetAmounts, targetTotalRatioPct, type TargetRatios } from "@/lib/calc/formulas";

/** 목표 레코드(숫자화) → 계산 필드 부착 응답. */
function serializeTarget(t: {
  year: number;
  targetSales: unknown;
  ratioA: unknown;
  ratioP: unknown;
  ratioIF: unknown;
  ratioEF: unknown;
}) {
  const targetSales = Number(t.targetSales);
  const r: TargetRatios = {
    ratioA: Number(t.ratioA),
    ratioP: Number(t.ratioP),
    ratioIF: Number(t.ratioIF),
    ratioEF: Number(t.ratioEF),
  };
  const totalRatioPct = targetTotalRatioPct(r);
  return {
    year: t.year,
    targetSales,
    ratios: r,
    amounts: targetAmounts(targetSales, r),
    totalRatioPct,
    ratioWarning: Math.abs(totalRatioPct - 1) > 1e-9, // 합 1%가 아니면 경고
  };
}

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const yearRaw = url.searchParams.get("year");
  const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
  if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

  const t = await prisma.annualTarget.findFirst({
    where: { orgId: session.orgId, plantId, year },
    select: { year: true, targetSales: true, ratioA: true, ratioP: true, ratioIF: true, ratioEF: true },
  });
  if (!t) return ok({ plantId, year, exists: false, target: null });
  return ok({ plantId, year, exists: true, target: serializeTarget(t) });
});

export const PUT = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = TargetPut.parse(await req.json());
  await assertPlantInOrg(session.orgId, body.plantId);

  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.annualTarget.upsert({
      where: { plantId_year: { plantId: body.plantId, year: body.year } },
      update: {
        targetSales: body.targetSales,
        ratioA: body.ratioA,
        ratioP: body.ratioP,
        ratioIF: body.ratioIF,
        ratioEF: body.ratioEF,
      },
      create: {
        orgId: session.orgId,
        plantId: body.plantId,
        year: body.year,
        targetSales: body.targetSales,
        ratioA: body.ratioA,
        ratioP: body.ratioP,
        ratioIF: body.ratioIF,
        ratioEF: body.ratioEF,
      },
      select: { year: true, targetSales: true, ratioA: true, ratioP: true, ratioIF: true, ratioEF: true },
    });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "UPDATE",
      table: "AnnualTarget",
      diff: { year: body.year },
    });
    return row;
  });

  return ok({ plantId: body.plantId, year: body.year, exists: true, target: serializeTarget(saved) });
});
