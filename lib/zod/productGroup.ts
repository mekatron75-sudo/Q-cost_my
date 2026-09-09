/**
 * lib/zod/productGroup.ts — 제품군(ProductGroup) POST/PATCH 입력 검증
 * 역할: code는 생성 시만(수정 불가·CostEntry 참조 무결성), name 필수, vehicleType/modelName은 표시용 선택
 * 연결: app/api/product-groups/route.ts(POST)·[id]/route.ts(PATCH) / DB ProductGroup(@@unique orgId,code)
 * ✅할것: 생성은 code·name 필수, 수정은 부분(코드 제외)·최소 1필드
 * ⛔말것: code 변경 허용 금지(CostEntry.productGroupId 참조 무결성), 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { z } from "zod";

export const ProductGroupCreate = z
  .object({
    code: z.string().min(1).max(20),
    name: z.string().min(1).max(200),
    vehicleType: z.string().max(100).nullish(),
    modelName: z.string().max(100).nullish(),
  })
  .strict();

export const ProductGroupPatch = z
  .object({
    name: z.string().min(1).max(200),
    vehicleType: z.string().max(100).nullable(),
    modelName: z.string().max(100).nullable(),
    active: z.boolean(),
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type ProductGroupCreateInput = z.infer<typeof ProductGroupCreate>;
export type ProductGroupPatchInput = z.infer<typeof ProductGroupPatch>;
