/**
 * lib/zod/user.ts — 사용자(User) 입력 검증 (생성·수정·비밀번호 변경)
 * 역할: UserPatch(역할·부서·활성) / UserCreate(이름·이메일·역할·부서) / PasswordChange(현재·새 비밀번호)
 * 연결: app/api/users/route.ts(POST)·[id]/route.ts(PATCH)·me/password/route.ts / lib/auth(PASSWORD_MIN_LEN) / DB구성 User
 * ✅할것: 최소 1필드(Patch), 이메일 소문자 정규화, deptId 문자열|null(무소속), 알 수 없는 필드 차단(strict)
 * ⛔말것: 여기서 password 해시 처리 금지(라우트가 lib/auth로), orgId 바디 수용 금지(세션에서만)
 * 최근변경: 2026-07-16 Phase 11b — UserCreate·PasswordChange 추가
 */
import { z } from "zod";
import { PASSWORD_MIN_LEN } from "@/lib/auth";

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

/** 사용자 생성(ADMIN). 임시 비밀번호는 서버가 생성 — 바디로 받지 않는다. */
export const UserCreate = z
  .object({
    name: z.string().trim().min(1, "이름을 입력하세요").max(60),
    email: z.string().trim().toLowerCase().email("이메일 형식이 올바르지 않습니다"),
    role: roleEnum,
    deptId: z.string().min(1).nullable().optional(),
  })
  .strict();

export type UserCreateInput = z.infer<typeof UserCreate>;

/** 본인 비밀번호 변경. 새 비밀번호 최소 길이 정책은 lib/auth 단일 출처. */
export const PasswordChange = z
  .object({
    currentPassword: z.string().min(1, "현재 비밀번호를 입력하세요"),
    newPassword: z.string().min(PASSWORD_MIN_LEN, `비밀번호는 최소 ${PASSWORD_MIN_LEN}자 이상이어야 합니다`),
  })
  .strict();

export type PasswordChangeInput = z.infer<typeof PasswordChange>;
