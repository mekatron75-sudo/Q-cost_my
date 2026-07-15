/**
 * lib/dashboard/filter.ts — home 대시보드 클라이언트 파생 로직(순수) — 누적필터·드릴다운·TOP10
 * 역할: 서버가 준 원장 행(row.total 포함)을 표시용으로 필터/그룹핑. 규제 계산(KPI·비율)은 서버 담당이라 여기 없음
 * 연결: components/dashboard/HomeDashboard / 검증 tests/dashboard-filter
 * ✅할것: 누적=같은해 1월~기준월, 드릴다운 toggle(재클릭 해제), TOP10은 row.total 합의 정렬(계산 재구현 아님)
 * ⛔말것: KPI·비율 공식 재구현 금지(서버 API 사용)
 * 최근변경: 2026-07-15 Phase 7 최초 작성
 */
export interface DashRow {
  id: string;
  yearMonth: string;
  occurredOn: string;
  deptName: string;
  category: "A" | "P" | "IF" | "EF";
  code: string;
  codeName: string;
  detail: string;
  laborCost: number;
  total: number;
}

const mnum = (ym: string) => parseInt(ym.slice(5, 7), 10);

/** 같은 해 1월~기준월(누적) 행만. */
export function cumulativeRows(rows: DashRow[], year: string, upToMonth: number): DashRow[] {
  return rows.filter((r) => r.yearMonth.slice(0, 4) === year && mnum(r.yearMonth) <= upToMonth);
}

export interface DashFilters {
  dept?: string;
  category?: "" | DashRow["category"];
  code?: string;
  search?: string;
}

/** 부서/분류/Code/검색 필터 적용(빈 값은 통과). */
export function applyFilters(rows: DashRow[], f: DashFilters): DashRow[] {
  const q = (f.search ?? "").trim();
  return rows.filter((r) =>
    (!f.dept || r.deptName === f.dept) &&
    (!f.category || r.category === f.category) &&
    (!f.code || r.code === f.code) &&
    (!q || `${r.deptName} ${r.code} ${r.codeName} ${r.detail}`.includes(q)),
  );
}

/** 드릴다운 토글: 같은 값 재클릭 → 해제(""), 아니면 선택. */
export function toggle<T extends string>(cur: T | "", next: T): T | "" {
  return cur === next ? "" : next;
}

export interface TopCode { code: string; label: string; sum: number }
/** Code별 합계 TOP N (row.total 합산 — 서버 계산값의 그룹핑). */
export function topCodes(rows: DashRow[], n = 10): TopCode[] {
  const by = new Map<string, TopCode>();
  for (const r of rows) {
    const e = by.get(r.code) ?? { code: r.code, label: `${r.code} ${r.codeName}`, sum: 0 };
    e.sum += r.total;
    by.set(r.code, e);
  }
  return [...by.values()].sort((a, b) => b.sum - a.sum).slice(0, n);
}
