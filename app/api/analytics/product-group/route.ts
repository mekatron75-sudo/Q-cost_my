/**
 * app/api/analytics/product-group/route.ts  — 화면 home(대시보드) "제품군별 Q-cost" 패널
 * 역할: GET 계산 — 제품군×분류 집계. mode=month(금월)|cum(누적). 저장값 없음. app/api/analytics/dept와 동일 패턴
 * 연결: lib/query/agg(loadAggEntries·loadProductGroupNames) + lib/calc/agg(buildProductGroup·monthEntries·cumulativeEntries)
 * ✅할것: 조회 orgId+plantId, mode에 따라 금월/누적 필터, 활성 제품군만 0 포함
 * ⛔말것: 집계 저장 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase D 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { loadAggEntries, loadProductGroupNames } from "@/lib/query/agg";
import { buildProductGroup, monthEntries, cumulativeEntries } from "@/lib/calc/agg";

const YM_RE = /^\d{4}-\d{2}$/;

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");

  const now = new Date();
  const yearMonth = url.searchParams.get("yearMonth")
    ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  if (!YM_RE.test(yearMonth)) throw new ValidationError("yearMonth는 YYYY-MM 형식이어야 합니다");
  const mode = url.searchParams.get("mode") === "cum" ? "cum" : "month";
  const year = parseInt(yearMonth.slice(0, 4), 10);

  const [all, groupNames] = await Promise.all([
    loadAggEntries(session.orgId, plantId, year),
    loadProductGroupNames(session.orgId),
  ]);
  const scoped = mode === "cum" ? cumulativeEntries(all, yearMonth) : monthEntries(all, yearMonth);

  return ok({ plantId, yearMonth, mode, rows: buildProductGroup(scoped, groupNames) });
});
