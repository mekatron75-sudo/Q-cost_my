/**
 * app/api/codes/import/route.ts  — 체계(참조) 시트 Import (ADMIN)
 * 역할: v7 체계(참조) 파싱→QcostCode upsert(orgId,code). 표준 34코드의 name/정의/산출식/주기/담당 갱신 + 신규 추가
 * 연결: lib/excel(parseWorkbook.codes) / DB구성 QcostCode(@@unique orgId,code) / lib/db/tenant(감사)
 * ✅할것: (orgId,code) 기준 upsert 멱등, 기존 category 보존은 파싱값 우선. AuditLog(IMPORT)
 * ⛔말것: code 삭제 금지(Import는 추가·갱신만), orgId 바디 신뢰 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, ImportRejectedError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { parseWorkbook } from "@/lib/excel";

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("file(.xlsx)이 필요합니다");

  let parsed;
  try {
    parsed = parseWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ImportRejectedError("엑셀 파일을 읽을 수 없습니다(형식 오류)");
  }
  const codes = parsed.codes;
  if (codes.length === 0) throw new ImportRejectedError("체계(참조) 시트에서 코드를 찾지 못했습니다");

  const result = await prisma.$transaction(async (tx) => {
    let upserted = 0;
    for (const c of codes) {
      await tx.qcostCode.upsert({
        where: { orgId_code: { orgId: session.orgId, code: c.code } },
        update: {
          category: c.category,
          name: c.name,
          definition: c.definition,
          formula: c.formula,
          cycle: c.cycle,
          ownerDept: c.ownerDept,
        },
        create: {
          orgId: session.orgId,
          category: c.category,
          code: c.code,
          name: c.name,
          definition: c.definition,
          formula: c.formula,
          cycle: c.cycle,
          ownerDept: c.ownerDept,
        },
      });
      upserted++;
    }
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "IMPORT",
      table: "QcostCode", diff: { upserted },
    });
    return { upserted };
  });

  return ok({ upserted: result.upserted });
});
