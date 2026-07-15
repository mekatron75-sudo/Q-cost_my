/**
 * lib/serialize/code.ts — QcostCode 정렬(분류 A→P→IF→EF, 코드 숫자순) 유틸
 * 연결: app/api/codes/route.ts(GET) / DB구성 QcostCode
 * ✅할것: 표시 순서 일관(분류→코드번호). 순수 함수
 * ⛔말것: 계산·집계 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import type { Category } from "@/lib/calc/formulas";

const CAT_ORDER: Record<Category, number> = { A: 0, P: 1, IF: 2, EF: 3 };

/** "A10" → 10, "S10-1" → 10.001 식 숫자 파생(코드 내 첫 숫자 기준 정렬키). */
function codeNum(code: string): number {
  const m = code.match(/(\d+)(?:-(\d+))?/);
  if (!m) return 0;
  return parseInt(m[1], 10) + (m[2] ? parseInt(m[2], 10) / 1000 : 0);
}

export function sortCodes<T extends { category: Category; code: string }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => CAT_ORDER[a.category] - CAT_ORDER[b.category] || codeNum(a.code) - codeNum(b.code),
  );
}
