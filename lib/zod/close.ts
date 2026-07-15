/**
 * lib/zod/close.ts — 월마감(MonthClose) 입력 검증
 * 역할: 마감 생성(plantId, yearMonth) / 재오픈 사유(reason 필수)
 * 연결: app/api/close/route.ts(POST)·[yearMonth]/route.ts(DELETE) / DB구성 MonthClose(@@unique plantId,yearMonth)
 * ✅할것: yearMonth는 YYYY-MM 형식, 재오픈 사유 필수(감사 추적)
 * ⛔말것: orgId 바디 수용 금지, 사유 없는 재오픈 허용 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { z } from "zod";

export const yearMonthRe = /^\d{4}-(0[1-9]|1[0-2])$/;

export const CloseCreate = z
  .object({
    plantId: z.string().min(1),
    yearMonth: z.string().regex(yearMonthRe, "yearMonth는 YYYY-MM 형식이어야 합니다"),
  })
  .strict();

export const CloseReopen = z
  .object({ reason: z.string().min(1, "재오픈 사유는 필수입니다").max(500) })
  .strict();

export type CloseCreateInput = z.infer<typeof CloseCreate>;
export type CloseReopenInput = z.infer<typeof CloseReopen>;
