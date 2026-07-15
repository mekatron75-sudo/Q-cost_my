/**
 * app/api/sales/import/route.ts  — 매출_입력 시트 Import (MANAGER)
 * 역할: v7 매출_입력 파싱→(plantId,year,month) upsert. 누적·전월대비는 저장 안 함(GET 계산)
 * 연결: lib/excel(parseWorkbook.sales) / lib/db/tenant(마감·감사) / DB구성 MonthlySales
 * ✅할것: year는 폼 파라미터(엑셀에 연도열 없음), 대상 월 마감이면 원자적 423, upsert 멱등, AuditLog(IMPORT)
 * ⛔말것: D(누적)·E(전월대비)열 신뢰/저장 금지("연간 합계" 행은 파서가 SKIP), orgId 바디 신뢰 금지
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, ImportRejectedError, MonthLockedError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { parseWorkbook } from "@/lib/excel";

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "MANAGER");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("file(.xlsx)이 필요합니다");
  const plantId = (form.get("plantId")?.toString() || session.plantId) ?? "";
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const yearRaw = form.get("year")?.toString();
  const year = yearRaw ? parseInt(yearRaw, 10) : NaN;
  if (!Number.isInteger(year)) throw new ValidationError("year가 필요합니다(매출 시트에 연도열이 없음)");
  await assertPlantInOrg(session.orgId, plantId);

  let parsed;
  try {
    parsed = parseWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ImportRejectedError("엑셀 파일을 읽을 수 없습니다(형식 오류)");
  }
  const sales = parsed.sales;
  if (sales.length === 0) throw new ImportRejectedError("매출_입력 시트에서 유효한 월 데이터를 찾지 못했습니다");

  // 대상 월 마감 가드
  const yms = sales.map((s) => `${year}-${String(s.month).padStart(2, "0")}`);
  const closed = await prisma.monthClose.findMany({
    where: { orgId: session.orgId, plantId, yearMonth: { in: yms } },
    select: { yearMonth: true },
  });
  if (closed.length > 0) throw new MonthLockedError(closed.map((c) => c.yearMonth).join(", "));

  await prisma.$transaction(async (tx) => {
    for (const s of sales) {
      await tx.monthlySales.upsert({
        where: { plantId_year_month: { plantId, year, month: s.month } },
        update: { amount: s.amount },
        create: { orgId: session.orgId, plantId, year, month: s.month, amount: s.amount },
      });
    }
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "IMPORT",
      table: "MonthlySales",
      diff: { year, months: sales.map((s) => s.month) },
    });
  });

  return ok({ upserted: sales.length, year, months: sales.map((s) => s.month) });
});
