/**
 * lib/zod/rate.ts — 임률·단가(RateItem) PUT 입력 검증 (기밀)
 * 역할: 코드 단위 upsert 바디 검증. group(S/CONTAINER)·code·name 필수, value는 숫자|null(右記 참조 등)
 * 연결: app/api/rates/route.ts(PUT) / DB구성 RateItem(@@unique plantId,code, isConfidential)
 * ✅할것: value nullable(참조값), unit·note 선택. 알 수 없는 필드 차단(strict)
 * ⛔말것: isConfidential 클라이언트 지정 금지(항상 true — 서버 강제)
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { z } from "zod";

export const rateGroupEnum = z.enum(["S", "CONTAINER"]);

export const RatePut = z
  .object({
    plantId: z.string().min(1),
    items: z
      .array(
        z
          .object({
            group: rateGroupEnum,
            code: z.string().min(1).max(20),
            name: z.string().min(1).max(200),
            value: z.number().finite().nullable().default(null),
            unit: z.string().max(50).nullish(),
            note: z.string().max(500).nullish(),
          })
          .strict(),
      )
      .min(1)
      .refine((a) => new Set(a.map((i) => i.code)).size === a.length, "code가 중복되었습니다"),
  })
  .strict();

export type RatePutInput = z.infer<typeof RatePut>;
