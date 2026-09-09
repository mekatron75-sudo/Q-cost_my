/**
 * lib/zod/partner.ts — 협력사·고객사(Partner) POST/PATCH 입력 검증
 * 역할: code는 생성 시만(수정 불가), type(SUPPLIER/CUSTOMER) enum, name 필수, bizNo/contact는 표시용 선택
 * 연결: app/api/partners/route.ts(POST)·[id]/route.ts(PATCH) / DB Partner(@@unique orgId,code)
 * ✅할것: 생성은 code·name·type 필수, 수정은 부분(코드 제외)·최소 1필드
 * ⛔말것: code 변경 허용 금지, 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { z } from "zod";

export const partnerTypeEnum = z.enum(["SUPPLIER", "CUSTOMER"]);

export const PartnerCreate = z
  .object({
    code: z.string().min(1).max(20),
    name: z.string().min(1).max(200),
    type: partnerTypeEnum,
    bizNo: z.string().max(50).nullish(),
    contact: z.string().max(200).nullish(),
  })
  .strict();

export const PartnerPatch = z
  .object({
    name: z.string().min(1).max(200),
    type: partnerTypeEnum,
    bizNo: z.string().max(50).nullable(),
    contact: z.string().max(200).nullable(),
    active: z.boolean(),
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type PartnerCreateInput = z.infer<typeof PartnerCreate>;
export type PartnerPatchInput = z.infer<typeof PartnerPatch>;
