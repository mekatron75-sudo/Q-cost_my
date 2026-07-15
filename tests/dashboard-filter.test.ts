/**
 * tests/dashboard-filter.test.ts
 * 역할: Phase 7 대시보드 파생 로직(순수) 검증 — 누적필터·드릴다운 toggle·다중필터·TOP10 그룹핑
 * 연결: lib/dashboard/filter (HomeDashboard가 사용) / 계산 재구현 아님(row.total 그룹핑)
 * ✅할것: 드릴다운 재클릭 해제·복합필터 교집합·TOP10 정렬 실검증
 * ⛔말것: KPI 공식 검증은 여기 아님(agg-dashboard가 담당)
 * 최근변경: 2026-07-15 Phase 7 최초 작성
 */
import { describe, it, expect } from "vitest";
import { cumulativeRows, applyFilters, toggle, topCodes, type DashRow } from "@/lib/dashboard/filter";

const mk = (o: Partial<DashRow>): DashRow => ({
  id: "x", yearMonth: "2026-06", occurredOn: "2026-06-09", deptName: "품질", category: "P",
  code: "P1", codeName: "예방", detail: "d", laborCost: 0, total: 100, ...o,
});

const ROWS: DashRow[] = [
  mk({ id: "1", yearMonth: "2026-05", deptName: "품질", category: "A", code: "A1", total: 50 }),
  mk({ id: "2", yearMonth: "2026-06", deptName: "품질", category: "P", code: "P1", total: 9400 }),
  mk({ id: "3", yearMonth: "2026-06", deptName: "물류", category: "EF", code: "EF1", total: 190 }),
  mk({ id: "4", yearMonth: "2026-07", deptName: "품질", category: "P", code: "P1", total: 999 }), // 기준월(6) 이후
];

describe("cumulativeRows", () => {
  it("같은 해 1~기준월만(7월 제외)", () => {
    const r = cumulativeRows(ROWS, "2026", 6);
    expect(r.map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});

describe("toggle (드릴다운)", () => {
  it("다른 값 → 선택, 같은 값 재클릭 → 해제", () => {
    expect(toggle("", "P")).toBe("P");
    expect(toggle("P", "A")).toBe("A");
    expect(toggle("P", "P")).toBe(""); // 재클릭 해제
  });
});

describe("applyFilters", () => {
  const base = cumulativeRows(ROWS, "2026", 6);
  it("분류 드릴다운(P) → P행만", () => {
    expect(applyFilters(base, { category: "P" }).map((r) => r.id)).toEqual(["2"]);
  });
  it("부서(물류)+분류(EF) 교집합", () => {
    expect(applyFilters(base, { dept: "물류", category: "EF" }).map((r) => r.id)).toEqual(["3"]);
  });
  it("검색어(상세/코드/부서 부분일치)", () => {
    expect(applyFilters(base, { search: "EF1" }).map((r) => r.id)).toEqual(["3"]);
  });
  it("빈 필터 → 전체", () => {
    expect(applyFilters(base, {})).toHaveLength(3);
  });
});

describe("topCodes", () => {
  it("Code별 합계 내림차순, label 포함", () => {
    const rows = [mk({ code: "P1", total: 100 }), mk({ code: "P1", total: 50 }), mk({ code: "A1", codeName: "감가", total: 200 })];
    const top = topCodes(rows, 10);
    expect(top[0]).toMatchObject({ code: "A1", sum: 200 });
    expect(top[1]).toMatchObject({ code: "P1", sum: 150 });
    expect(top[0].label).toContain("감가");
  });
});
