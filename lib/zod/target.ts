/**
 * lib/zod/target.ts — 연간 목표 PUT 입력 검증
 * 역할: 목표 누적매출·분류별 비율(A/P/IF/EF) 검증. 비율합≠1%는 경고(저장 허용) — 라우트가 판정
 * 연결: app/api/targets/route.ts(PUT) / lib/calc/formulas(targetAmounts·targetTotalRatioPct) / DB구성 AnnualTarget
 * ✅할것: 비율은 0~1(예: 0.003=0.3%), targetSales≥0. 환산 목표금액은 GET에서 계산
 * ⛔말것: 목표금액(계산값) 수용 금지(strict), 비율합 강제 거부 금지(경고만)
 * 최근변경: 2026-07-15 Phase 5a 최초 작성
 */
import { z } from "zod";
import { yearField } from "@/lib/zod/sales";

const ratio = z.number().finite().min(0).max(1);

export const TargetPut = z
  .object({
    plantId: z.string().min(1),
    year: yearField,
    targetSales: z.number().finite().nonnegative(),
    ratioA: ratio,
    ratioP: ratio,
    ratioIF: ratio,
    ratioEF: ratio,
  })
  .strict();

export type TargetPutInput = z.infer<typeof TargetPut>;
