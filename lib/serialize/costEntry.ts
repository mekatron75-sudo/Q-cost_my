/**
 * lib/serialize/costEntry.ts
 * 역할: CostEntry(+code·dept 조인) → API 응답 행 변환. 계산필드(laborCost·total)를 formulas로 붙임(저장값 아님)
 * 연결: app/api/cost-entries/route.ts(GET·POST)·[id]/route.ts(PATCH) / lib/calc/formulas.ts
 * ✅할것: Decimal→number 변환은 여기 한 곳. category는 조인된 code.category. 금액 단위 천원 유지
 * ⛔말것: laborCost·total을 DB에 다시 쓰지 말 것. 반올림/표시 포맷 금지(표시층 담당)
 * 최근변경: 2026-08-24 대시보드 확장 Phase B — productGroupId·pafProblemId·pafAreaId·pafFailureId(nullable id) 통과 필드 추가
 */
import type { Category } from "@/lib/calc/formulas";
import { laborCost, entryTotal } from "@/lib/calc/formulas";

/** Prisma가 조인해 넘겨주는 최소 형태(정확한 select와 일치). */
export interface CostEntryRow {
  id: string;
  plantId: string;
  deptId: string;
  codeId: string;
  occurredOn: Date;
  yearMonth: string;
  detail: string;
  hours: unknown;
  headcount: unknown;
  rate: unknown;
  materialCost: unknown;
  outsourceCost: unknown;
  travelCost: unknown;
  feeCost: unknown;
  disposalCost: unknown;
  etcCost: unknown;
  writerName: string | null;
  productGroupId: string | null;
  pafProblemId: string | null;
  pafAreaId: string | null;
  pafFailureId: string | null;
  code: { code: string; name: string; category: Category };
  dept: { name: string };
}

const dec = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const dec0 = (v: unknown): number => dec(v) ?? 0;

export interface SerializedCostEntry {
  id: string;
  plantId: string;
  deptId: string;
  deptName: string;
  codeId: string;
  code: string;
  codeName: string;
  category: Category;
  occurredOn: string; // YYYY-MM-DD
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
  laborCost: number; // 계산
  total: number; // 계산
  writerName: string | null;
  productGroupId: string | null;
  pafProblemId: string | null;
  pafAreaId: string | null;
  pafFailureId: string | null;
}

export function serializeCostEntry(e: CostEntryRow): SerializedCostEntry {
  const hours = dec(e.hours);
  const headcount = dec(e.headcount);
  const rate = dec(e.rate);
  const materialCost = dec0(e.materialCost);
  const outsourceCost = dec0(e.outsourceCost);
  const travelCost = dec0(e.travelCost);
  const feeCost = dec0(e.feeCost);
  const disposalCost = dec0(e.disposalCost);
  const etcCost = dec0(e.etcCost);
  const category = e.code.category;

  const labor = laborCost(hours, headcount, rate);
  const total = entryTotal({
    category,
    hours,
    headcount,
    rate,
    materialCost,
    outsourceCost,
    travelCost,
    feeCost,
    disposalCost,
    etcCost,
  });

  return {
    id: e.id,
    plantId: e.plantId,
    deptId: e.deptId,
    deptName: e.dept.name,
    codeId: e.codeId,
    code: e.code.code,
    codeName: e.code.name,
    category,
    occurredOn: e.occurredOn.toISOString().slice(0, 10),
    yearMonth: e.yearMonth,
    detail: e.detail,
    hours,
    headcount,
    rate,
    materialCost,
    outsourceCost,
    travelCost,
    feeCost,
    disposalCost,
    etcCost,
    laborCost: labor,
    total,
    writerName: e.writerName,
    productGroupId: e.productGroupId,
    pafProblemId: e.pafProblemId,
    pafAreaId: e.pafAreaId,
    pafFailureId: e.pafFailureId,
  };
}

/** select 정본 — 라우트가 이 select로 조회해야 CostEntryRow 형태가 보장됨. */
export const COST_ENTRY_SELECT = {
  id: true,
  plantId: true,
  deptId: true,
  codeId: true,
  occurredOn: true,
  yearMonth: true,
  detail: true,
  hours: true,
  headcount: true,
  rate: true,
  materialCost: true,
  outsourceCost: true,
  travelCost: true,
  feeCost: true,
  disposalCost: true,
  etcCost: true,
  writerName: true,
  productGroupId: true,
  pafProblemId: true,
  pafAreaId: true,
  pafFailureId: true,
  code: { select: { code: true, name: true, category: true } },
  dept: { select: { name: true } },
} as const;
