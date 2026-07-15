/**
 * lib/zod/plant.ts — 공장(Plant) 생성/수정 입력 검증
 * 역할: name만 편집 대상(@@unique orgId,name). 생성·수정 모두 name 필수
 * 연결: app/api/plants/route.ts(POST)·[id]/route.ts(PATCH) / DB구성 Plant
 * ✅할것: name 필수·길이 제한, 알 수 없는 필드 차단(strict)
 * ⛔말것: orgId 바디 수용 금지(세션 주입), id 변경 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { z } from "zod";

export const PlantCreate = z.object({ name: z.string().min(1).max(100) }).strict();
export const PlantPatch = z.object({ name: z.string().min(1).max(100) }).strict();

export type PlantCreateInput = z.infer<typeof PlantCreate>;
export type PlantPatchInput = z.infer<typeof PlantPatch>;
