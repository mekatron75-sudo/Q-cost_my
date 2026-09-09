/**
 * lib/zod/costEntry.ts
 * 역할: cost-entries POST/PATCH 입력 검증 — 표준 필드만 허용, 계산필드(laborCost·total 등) 전송 시 400(strict)
 * 연결: app/api/cost-entries/route.ts(POST)·[id]/route.ts(PATCH) / DB구성 CostEntry 컬럼 / API명세 §2
 * ✅할것: 금액 단위 천원(number, 음수 불가), occurredOn=YYYY-MM-DD, yearMonth는 서버 파생(deriveYearMonth)
 * ⛔말것: laborCost·total 등 계산필드 수용 금지(.strict로 차단). 여기서 DB·계산 수행 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase B — productGroupId·pafProblemId·pafAreaId·pafFailureId(선택, nullable) 추가
 */
import { z } from "zod";

const money = z.number().finite().nonnegative();
const meas = z.number().finite().nonnegative().nullable();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const dateStr = z
  .string()
  .regex(DATE_RE, "발생일은 YYYY-MM-DD 형식이어야 합니다")
  .refine((s) => !Number.isNaN(Date.parse(s)), "유효한 날짜가 아닙니다");

/** POST — 단건 생성. 계산필드/오탈자 키는 .strict()가 400으로 반려. */
export const CostEntryCreate = z
  .object({
    plantId: z.string().min(1),
    deptId: z.string().min(1),
    codeId: z.string().min(1),
    occurredOn: dateStr,
    detail: z.string().max(500).default(""),
    hours: meas.optional().default(null),
    headcount: meas.optional().default(null),
    rate: meas.optional().default(null),
    materialCost: money.optional().default(0),
    outsourceCost: money.optional().default(0),
    travelCost: money.optional().default(0),
    feeCost: money.optional().default(0),
    disposalCost: money.optional().default(0),
    etcCost: money.optional().default(0),
    productGroupId: z.string().min(1).nullish(),
    pafProblemId: z.string().min(1).nullish(),
    pafAreaId: z.string().min(1).nullish(),
    pafFailureId: z.string().min(1).nullish(),
  })
  .strict("계산필드(laborCost·total) 또는 알 수 없는 필드는 보낼 수 없습니다");

/** PATCH — 부분 수정. plantId는 이동 금지(불변). 최소 1개 필드 필요. */
export const CostEntryPatch = z
  .object({
    deptId: z.string().min(1),
    codeId: z.string().min(1),
    occurredOn: dateStr,
    detail: z.string().max(500),
    hours: meas,
    headcount: meas,
    rate: meas,
    materialCost: money,
    outsourceCost: money,
    travelCost: money,
    feeCost: money,
    disposalCost: money,
    etcCost: money,
    productGroupId: z.string().min(1).nullable(),
    pafProblemId: z.string().min(1).nullable(),
    pafAreaId: z.string().min(1).nullable(),
    pafFailureId: z.string().min(1).nullable(),
  })
  .strict("계산필드(laborCost·total) 또는 알 수 없는 필드는 보낼 수 없습니다")
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type CostEntryCreateInput = z.infer<typeof CostEntryCreate>;
export type CostEntryPatchInput = z.infer<typeof CostEntryPatch>;

/** occurredOn(YYYY-MM-DD) → UTC Date (파서와 동일 기준) + yearMonth(YYYY-MM) */
export function deriveDate(occurredOn: string): { date: Date; yearMonth: string } {
  const [y, m, d] = occurredOn.split("-").map((s) => parseInt(s, 10));
  return {
    date: new Date(Date.UTC(y, m - 1, d)),
    yearMonth: `${y}-${String(m).padStart(2, "0")}`,
  };
}
