/**
 * lib/import/costImport.ts
 * 역할: 파싱된 CostEntry 행(lib/excel)의 dept이름·code문자열 → DB id 해석 + 미해석 반려. 멱등 전략은 라우트가 수행
 * 연결: app/api/cost-entries/import/route.ts / lib/excel(ParsedCostEntry·ParseReject) / prisma Department·QcostCode
 * ✅할것: dept 없음→DEPT_NOT_FOUND, code 없음→CODE_NOT_FOUND 반려(집계 제외). 순수 함수(DB 접근 없음 — 맵은 라우트가 주입)
 * ⛔말것: 자동 부서/코드 추측 금지, 계산값 산출 금지(저장은 원자료만). 여기서 삭제/삽입 금지
 * 최근변경: 2026-07-15 Phase 4b 최초 작성
 */
import type { ParsedCostEntry, ParseReject } from "@/lib/excel";

/** 라우트가 orgId·plantId·createdBy를 덧붙여 createMany에 사용. */
export interface ResolvedCostEntry {
  deptId: string;
  codeId: string;
  occurredOn: Date;
  yearMonth: string;
  detail: string;
  hours: number | null;
  headcount: number | null;
  rate: number | null;
  materialCost: number;
  outsourceCost: number;
  travelCost: number;
  feeCost: number;
  disposalCost: number;
  etcCost: number;
  writerName: string | null;
}

export interface ResolveResult {
  resolved: ResolvedCostEntry[];
  rejected: ParseReject[];
  /** resolved에 등장한 고유 yearMonth(멱등 교체 범위) */
  months: string[];
}

/**
 * @param parsed  파서 산출 유효행(parser 단계 반려는 별도 rejected로 이미 걸러짐)
 * @param deptMap Department.name → id (org 스코프)
 * @param codeMap QcostCode.code → id (org 스코프)
 */
export function resolveCostEntries(
  parsed: ParsedCostEntry[],
  deptMap: Map<string, string>,
  codeMap: Map<string, string>,
): ResolveResult {
  const resolved: ResolvedCostEntry[] = [];
  const rejected: ParseReject[] = [];
  const monthSet = new Set<string>();

  for (const e of parsed) {
    const deptId = deptMap.get(e.deptName);
    if (!deptId) {
      rejected.push({ sheet: e.sheet, row: e.rowNo, reason: `DEPT_NOT_FOUND: ${e.deptName}` });
      continue;
    }
    const codeId = codeMap.get(e.code);
    if (!codeId) {
      rejected.push({ sheet: e.sheet, row: e.rowNo, reason: `CODE_NOT_FOUND: ${e.code}` });
      continue;
    }
    monthSet.add(e.yearMonth);
    resolved.push({
      deptId,
      codeId,
      occurredOn: e.occurredOn,
      yearMonth: e.yearMonth,
      detail: e.detail,
      hours: e.hours,
      headcount: e.headcount,
      rate: e.rate,
      materialCost: e.materialCost,
      outsourceCost: e.outsourceCost,
      travelCost: e.travelCost,
      feeCost: e.feeCost,
      disposalCost: e.disposalCost,
      etcCost: e.etcCost,
      writerName: e.writerName,
    });
  }

  return { resolved, rejected, months: [...monthSet].sort() };
}
