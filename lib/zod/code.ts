/**
 * lib/zod/code.ts — Q-cost 코드(QcostCode) POST/PATCH 입력 검증
 * 역할: category(A/P/IF/EF)·cycle(MONTHLY/HALF/CASE) enum, code는 생성 시만(수정 불가·참조 안정성)
 * 연결: app/api/codes/route.ts(POST)·[id]/route.ts(PATCH) / DB구성 QcostCode(@@unique orgId,code)
 * ✅할것: 생성은 category·code·name 필수, 수정은 부분(코드 제외)·최소 1필드
 * ⛔말것: code 변경 허용 금지(CostEntry 참조 무결성), 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { z } from "zod";

export const categoryEnum = z.enum(["A", "P", "IF", "EF"]);
export const cycleEnum = z.enum(["MONTHLY", "HALF", "CASE"]);

export const CodeCreate = z
  .object({
    category: categoryEnum,
    code: z.string().min(1).max(20),
    name: z.string().min(1).max(200),
    definition: z.string().max(1000).nullish(),
    formula: z.string().max(500).nullish(),
    cycle: cycleEnum.default("MONTHLY"),
    ownerDept: z.string().max(100).nullish(),
  })
  .strict();

export const CodePatch = z
  .object({
    category: categoryEnum,
    name: z.string().min(1).max(200),
    definition: z.string().max(1000).nullable(),
    formula: z.string().max(500).nullable(),
    cycle: cycleEnum,
    ownerDept: z.string().max(100).nullable(),
    active: z.boolean(),
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type CodeCreateInput = z.infer<typeof CodeCreate>;
export type CodePatchInput = z.infer<typeof CodePatch>;
