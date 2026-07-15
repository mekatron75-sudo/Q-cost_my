/**
 * app/api/cost-entries/import/route.ts  — 화면 cost의 엑셀 Import (★핵심)
 * 역할: v7 부서_입력 파싱→dept·code id 해석→검증→트랜잭션 저장. 멱등=«공장+파일에 있는 월»만 삭제 후 삽입
 * 연결: lib/excel(parseWorkbook) / lib/import/costImport(해석) / lib/db/tenant(마감가드·감사) / lib/session
 * ✅할것: 대상 월이 하나라도 마감이면 423(원자적 거부), 부분 반려는 200+rejected[], 삭제·삽입·감사는 한 트랜잭션. dryRun=1이면 저장 없이 미리보기 요약만
 * ⛔말것: 분류≠Code 자동 우선 금지(파서가 반려), 계산값 저장 금지, orgId 바디 신뢰 금지, 다른 시트(매출·코드)는 여기서 저장 금지
 * 최근변경: 2026-07-15 Phase 4b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, ImportRejectedError, MonthLockedError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertPlantInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { parseWorkbook } from "@/lib/excel";
import { resolveCostEntries } from "@/lib/import/costImport";

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "EDITOR");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ValidationError("file(.xlsx)이 필요합니다");
  const plantId = (form.get("plantId")?.toString() || session.plantId) ?? "";
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const dryRun = ["1", "true", "on"].includes((form.get("dryRun")?.toString() ?? "").toLowerCase());
  await assertPlantInOrg(session.orgId, plantId);

  // 파싱 (열 수 없는 파일은 전체 실패 422)
  let parsed;
  try {
    parsed = parseWorkbook(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ImportRejectedError("엑셀 파일을 읽을 수 없습니다(형식 오류)");
  }

  // org 스코프 dept·code 맵
  const [depts, codes] = await Promise.all([
    prisma.department.findMany({ where: { orgId: session.orgId }, select: { id: true, name: true } }),
    prisma.qcostCode.findMany({ where: { orgId: session.orgId }, select: { id: true, code: true } }),
  ]);
  const deptMap = new Map(depts.map((d) => [d.name, d.id]));
  const codeMap = new Map(codes.map((c) => [c.code, c.id]));

  const { resolved, rejected: resolveRejected, months } = resolveCostEntries(
    parsed.entries,
    deptMap,
    codeMap,
  );
  const rejected = [...parsed.rejected, ...resolveRejected];

  // 교체 대상 월 중 마감이 있으면 원자적 거부(423)
  if (months.length > 0) {
    const closed = await prisma.monthClose.findMany({
      where: { orgId: session.orgId, plantId, yearMonth: { in: months } },
      select: { yearMonth: true },
    });
    if (closed.length > 0) throw new MonthLockedError(closed.map((c) => c.yearMonth).join(", "));
  }

  // dryRun: 저장 없이 미리보기 요약만(모달 확인용)
  if (dryRun) {
    return ok({
      dryRun: true,
      inserted: resolved.length,
      replacedMonths: months,
      rejected,
      warnings: parsed.warnings,
    });
  }

  // 멱등 교체: 파일에 있는 월만 삭제 → 파싱행 삽입 → 감사 (한 트랜잭션)
  const result = await prisma.$transaction(async (tx) => {
    const del = months.length
      ? await tx.costEntry.deleteMany({
          where: { orgId: session.orgId, plantId, yearMonth: { in: months } },
        })
      : { count: 0 };
    const ins = resolved.length
      ? await tx.costEntry.createMany({
          data: resolved.map((r) => ({
            orgId: session.orgId,
            plantId,
            deptId: r.deptId,
            codeId: r.codeId,
            occurredOn: r.occurredOn,
            yearMonth: r.yearMonth,
            detail: r.detail,
            hours: r.hours,
            headcount: r.headcount,
            rate: r.rate,
            materialCost: r.materialCost,
            outsourceCost: r.outsourceCost,
            travelCost: r.travelCost,
            feeCost: r.feeCost,
            disposalCost: r.disposalCost,
            etcCost: r.etcCost,
            writerName: r.writerName,
            createdBy: session.userId,
          })),
        })
      : { count: 0 };
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "IMPORT",
      table: "CostEntry",
      diff: { inserted: ins.count, deleted: del.count, months, rejected: rejected.length },
    });
    return { inserted: ins.count, deleted: del.count };
  });

  return ok({
    inserted: result.inserted,
    deleted: result.deleted,
    replacedMonths: months,
    rejected,
    warnings: parsed.warnings,
  });
});
