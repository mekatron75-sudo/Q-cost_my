/**
 * lib/zod/user.ts — 사용자(User) 수정 입력 검증 (역할·부서·활성만)
 * 역할: PATCH 전용. role(ADMIN>MANAGER>EDITOR>VIEWER)·deptId(nullable)·active만 변경. 생성·비밀번호는 Phase 11
 * 연결: app/api/users/[id]/route.ts(PATCH) / DB구성 User
 * ✅할것: 최소 1필드, deptId는 문자열|null(무소속 허용), 알 수 없는 필드 차단(strict)
 * ⛔말것: password·email·name·orgId 수정 수용 금지(여기 스키마에 없음), 사용자 생성 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { z } from "zod";

export const roleEnum = z.enum(["ADMIN", "MANAGER", "EDITOR", "VIEWER"]);

export const UserPatch = z
  .object({
    role: roleEnum,
    deptId: z.string().min(1).nullable(),
    active: z.boolean(),
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type UserPatchInput = z.infer<typeof UserPatch>;
