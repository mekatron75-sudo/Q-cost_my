/**
 * lib/zod/pafStructureCode.ts — PAF 구조분류(PafStructureCode) POST/PATCH 입력 검증
 * 역할: dimension(PROBLEM/AREA/FAILURE) enum, code는 생성 시만(수정 불가·CostEntry 참조 무결성), name 필수
 * 연결: app/api/paf-structure-codes/route.ts(POST)·[id]/route.ts(PATCH) / DB PafStructureCode(@@unique orgId,code)
 * ✅할것: 생성은 dimension·code·name 필수, 수정은 부분(코드·dimension 제외)·최소 1필드
 * ⛔말것: code·dimension 변경 허용 금지(CostEntry.pafProblemId 등 참조 무결성), 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { z } from "zod";

export const pafDimensionEnum = z.enum(["PROBLEM", "AREA", "FAILURE"]);

export const PafStructureCodeCreate = z
  .object({
    dimension: pafDimensionEnum,
    code: z.string().min(1).max(20),
    name: z.string().min(1).max(200),
  })
  .strict();

export const PafStructureCodePatch = z
  .object({
    name: z.string().min(1).max(200),
    active: z.boolean(),
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type PafStructureCodeCreateInput = z.infer<typeof PafStructureCodeCreate>;
export type PafStructureCodePatchInput = z.infer<typeof PafStructureCodePatch>;
