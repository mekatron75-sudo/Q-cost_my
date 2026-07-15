/**
 * app/api/analytics/paf/route.ts  — 화면 paf(PAF 구조 분석)
 * 역할: GET 계산 — 적합비용(A+P) vs 실패비용(IF+EF) 구조비 + 월별 스택. 저장값 없음
 * 연결: lib/query/agg(loadAggEntries) + lib/calc/agg(buildPaf) / DB구성 CostEntry
 * ✅할것: 조회 orgId+plantId+year, 전부 GET 계산
 * ⛔말것: 집계 저장 금지
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries } from "@/lib/query/agg";
import { buildPaf } from "@/lib/calc/agg";

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const yearRaw = url.searchParams.get("year");
  const year = yearRaw ? parseInt(yearRaw, 10) : new Date().getUTCFullYear();
  if (!Number.isInteger(year)) throw new ValidationError("year가 유효하지 않습니다");

  const entries = await loadAggEntries(session.orgId, plantId, year);
  return ok({ plantId, year, ...buildPaf(entries, year) });
});
