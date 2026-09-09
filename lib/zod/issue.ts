/**
 * lib/zod/issue.ts — 이슈(Issue) POST/PATCH 입력 검증
 * 역할: deptId·occurredOn·title 필수, PAF 구조분류·costEntryId·status는 선택
 * 연결: app/api/issues/route.ts(POST)·[id]/route.ts(PATCH) / DB Issue
 * ✅할것: 생성은 deptId·occurredOn·title 필수, 수정은 부분·최소 1필드
 * ⛔말것: 알 수 없는 필드 수용 금지(strict)
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
import { z } from "zod";
import { workStatusEnum } from "@/lib/zod/task";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateStr = z.string().regex(DATE_RE, "발생일은 YYYY-MM-DD 형식이어야 합니다");

export const IssueCreate = z
  .object({
    deptId: z.string().min(1),
    occurredOn: dateStr,
    title: z.string().min(1).max(200),
    description: z.string().max(1000).nullish(),
    pafProblemId: z.string().min(1).nullish(),
    pafAreaId: z.string().min(1).nullish(),
    pafFailureId: z.string().min(1).nullish(),
    costEntryId: z.string().min(1).nullish(),
    status: workStatusEnum.default("OPEN"),
  })
  .strict();

export const IssuePatch = z
  .object({
    deptId: z.string().min(1),
    occurredOn: dateStr,
    title: z.string().min(1).max(200),
    description: z.string().max(1000).nullable(),
    pafProblemId: z.string().min(1).nullable(),
    pafAreaId: z.string().min(1).nullable(),
    pafFailureId: z.string().min(1).nullable(),
    costEntryId: z.string().min(1).nullable(),
    status: workStatusEnum,
  })
  .strict()
  .partial()
  .refine((o) => Object.keys(o).length > 0, "수정할 필드가 없습니다");

export type IssueCreateInput = z.infer<typeof IssueCreate>;
export type IssuePatchInput = z.infer<typeof IssuePatch>;
