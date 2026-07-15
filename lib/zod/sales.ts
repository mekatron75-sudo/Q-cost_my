/**
 * lib/zod/sales.ts — 매출 PUT/Import 입력 검증
 * 역할: 월 단위 upsert 바디 검증(월 1~12·금액 천원≥0). 누적·전월대비 등 계산필드 차단(strict)
 * 연결: app/api/sales/route.ts(PUT)·import / DB구성 MonthlySales(@@unique plantId,year,month)
 * ✅할것: month 1~12·중복 금지, amount 음수 불가, year 2000~2100
 * ⛔말것: cumulative·momPercent 등 계산필드 수용 금지
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { z } from "zod";

export const yearField = z.number().int().min(2000).max(2100);

export const SalesPut = z
  .object({
    plantId: z.string().min(1),
    year: yearField,
    months: z
      .array(
        z
          .object({
            month: z.number().int().min(1).max(12),
            amount: z.number().finite().nonnegative(),
          })
          .strict(),
      )
      .min(1)
      .refine(
        (arr) => new Set(arr.map((m) => m.month)).size === arr.length,
        "월(month)이 중복되었습니다",
      ),
  })
  .strict();

export type SalesPutInput = z.infer<typeof SalesPut>;
