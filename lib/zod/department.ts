/**
 * lib/zod/department.ts — 부서(Department) 생성/수정 입력 검증
 * 역할: name(@@unique orgId,name) + sortNo(정렬). 수정은 부분(최소 1필드)
 * 연결: app/api/departments/route.ts(POST)·[id]/route.ts(PATCH) / DB구성 Department
 * ✅할것: 생성 name 필수, sortNo 정수, 알 수 없는 필드 차단(strict)
 * ⛔말것: orgId 바디 수용 금지, name을 빈 문자열로 수용 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { z } from "zod";

export const DeptCreate = z
  .object({ name: z.string().min(1).max(100), sortNo: z.number().int().min(0).max(9999).optional() })
  .strict();

export const DeptPatch = z
  .object({ name: z.string().min(1).max(100), sortNo: z.number().int().min(0).max(9999) })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type DeptCreateInput = z.infer<typeof DeptCreate>;
export type DeptPatchInput = z.infer<typeof DeptPatch>;
