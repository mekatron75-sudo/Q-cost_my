/**
 * app/api/rates/import/route.ts  — 임률_단가표(참조) 시트 Import (ADMIN, 기밀)
 * 역할: v7 임률_단가표 파싱→RateItem upsert(plantId,code). S1~S13 + 공정별 용기단가(S10-x)
 * 연결: lib/excel(parseWorkbook.rates) / DB구성 RateItem(@@unique plantId,code) / lib/db/tenant(감사)
 * ✅할것: (plantId,code) upsert 멱등, isConfidential 항상 true(서버 강제), AuditLog(IMPORT)
 * ⛔말것: VIEWER/EDITOR 접근 금지(ADMIN), 값 응답에 기밀 원자료 나열 최소화(건수만)
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, ImportRejectedError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { parseWorkbook } from "@/lib/excel";

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("file(.xlsx)이 필요합니다");
  const plantId = (form.get("plantId")?.toString() || session.plantId) ?? "";
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  await assertPlantInOrg(session.orgId, plantId);

  let parsed;
  try {
    parsed = parseWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ImportRejectedError("엑셀 파일을 읽을 수 없습니다(형식 오류)");
  }
  const rates = parsed.rates;
  if (rates.length === 0) throw new ImportRejectedError("임률_단가표(참조) 시트에서 항목을 찾지 못했습니다");

  const result = await prisma.$transaction(async (tx) => {
    for (const r of rates) {
      await tx.rateItem.upsert({
        where: { plantId_code: { plantId, code: r.code } },
        update: { group: r.group, name: r.name, value: r.value, note: r.note, isConfidential: true },
        create: {
          orgId: session.orgId, plantId, group: r.group, code: r.code,
          name: r.name, value: r.value, note: r.note, isConfidential: true,
        },
      });
    }
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "IMPORT",
      table: "RateItem", diff: { upserted: rates.length },
    });
    return { upserted: rates.length };
  });

  return ok({ upserted: result.upserted });
});
