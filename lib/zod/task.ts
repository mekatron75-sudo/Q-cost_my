/**
 * lib/zod/task.ts — 과제(Task) POST/PATCH 입력 검증
 * 역할: deptId·title·ownerName 필수, dueDate(YYYY-MM-DD)·progressPct(0~100)·status(OPEN/IN_PROGRESS/DONE)
 * 연결: app/api/tasks/route.ts(POST)·[id]/route.ts(PATCH) / DB Task
 * ✅할것: 생성은 deptId·title·ownerName 필수, 수정은 부분·최소 1필드
 * ⛔말것: 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { z } from "zod";

export const workStatusEnum = z.enum(["OPEN", "IN_PROGRESS", "DONE"]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dueDateStr = z.string().regex(DATE_RE, "기한은 YYYY-MM-DD 형식이어야 합니다").nullish();

export const TaskCreate = z
  .object({
    deptId: z.string().min(1),
    title: z.string().min(1).max(200),
    category: z.string().max(100).nullish(),
    ownerName: z.string().min(1).max(100),
    dueDate: dueDateStr,
    progressPct: z.number().int().min(0).max(100).default(0),
    status: workStatusEnum.default("OPEN"),
  })
  .strict();

export const TaskPatch = z
  .object({
    deptId: z.string().min(1),
    title: z.string().min(1).max(200),
    category: z.string().max(100).nullable(),
    ownerName: z.string().min(1).max(100),
    dueDate: z.string().regex(DATE_RE, "기한은 YYYY-MM-DD 형식이어야 합니다").nullable(),
    progressPct: z.number().int().min(0).max(100),
    status: workStatusEnum,
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type TaskCreateInput = z.infer<typeof TaskCreate>;
export type TaskPatchInput = z.infer<typeof TaskPatch>;
