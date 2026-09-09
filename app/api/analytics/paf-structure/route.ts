/**
 * app/api/analytics/paf-structure/route.ts  — 화면 paf-structure(고장구조 분석)
 * 역할: GET 계산 — 문제×영역×고장 조합별 누적 Q-cost·비중·전월대비. 저장값 없음
 * 연결: lib/query/agg(loadPafStructureEntries) + lib/calc/agg(buildPafStructure) / DB구성 CostEntry.pafProblemId 등
 * ✅할것: 조회 orgId+plantId+yearMonth, 전부 GET 계산, top 파라미터로 상위 N개만 반환(대시보드 패널용)
 * ⛔말것: 집계 저장 금지. 기존 /api/analytics/paf(비용분류 A/P/IF/EF)와 혼동 금지 — 이 라우트는 문제/영역/고장 구조분류 전용
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadPafStructureEntries } from "@/lib/query/agg";
import { buildPafStructure } from "@/lib/calc/agg";

const YM_RE = /^\d{4}-\d{2}$/;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");

  const yearMonth = url.searchParams.get("yearMonth") ?? undefined;
  if (!yearMonth || !YM_RE.test(yearMonth)) throw new ValidationError("yearMonth(YYYY-MM)가 필요합니다");
  const year = parseInt(yearMonth.slice(0, 4), 10);

  const topRaw = url.searchParams.get("top");
  const top = topRaw ? parseInt(topRaw, 10) : undefined;
  if (topRaw && (!Number.isInteger(top) || (top as number) <= 0)) {
    throw new ValidationError("top은 양의 정수여야 합니다");
  }

  const entries = await loadPafStructureEntries(session.orgId, plantId, year);
  const rows = buildPafStructure(entries, yearMonth);
  return ok({ plantId, yearMonth, rows: top ? rows.slice(0, top) : rows, count: rows.length });
});
