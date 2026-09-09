/**
 * tests/cost-import-export-unit.test.ts
 * 역할: Phase 4b 순수 로직 — Import 해석(dept/code id, 미해석 반려·월수집)·Export 워크북 왕복(합계 보존)
 * 연결: lib/import/costImport · lib/export/costExport · lib/excel(파서, 픽스처 있으면 왕복)
 * ✅할것: DEPT/CODE_NOT_FOUND 반려, months 수집, export→재파싱 합계 일치 실검증
 * ⛔말것: DB·HTTP 의존 금지(라우트는 별도 실측 스크립트로 검증)
 * 최근변경: 2026-07-15 Phase 4b 최초 작성
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { resolveCostEntries } from "@/lib/import/costImport";
import { buildCostWorkbook } from "@/lib/export/costExport";
import { parseWorkbook, type ParsedCostEntry } from "@/lib/excel";
import { serializeCostEntry, type CostEntryRow } from "@/lib/serialize/costEntry";
import { sumByCategory, type CostLike } from "@/lib/calc/formulas";
import * as XLSX from "xlsx";

const mkParsed = (over: Partial<ParsedCostEntry>): ParsedCostEntry => ({
  sheet: "품질_입력", rowNo: 5, deptName: "품질", code: "P1", category: "P",
  sheetCategory: "예방비용", occurredOn: new Date(Date.UTC(2026, 5, 9)), yearMonth: "2026-06",
  detail: "d", hours: null, headcount: null, rate: null,
  materialCost: 0, outsourceCost: 0, travelCost: 0, feeCost: 0, disposalCost: 0, etcCost: 0,
  writerName: null, excelLabor: null, excelTotal: null, ...over,
});

describe("resolveCostEntries", () => {
  const deptMap = new Map([["품질", "d-q"], ["생산", "d-p"]]);
  const codeMap = new Map([["P1", "c-p1"], ["A10", "c-a10"]]);

  it("정상 해석 + months 수집", () => {
    const r = resolveCostEntries(
      [mkParsed({ code: "P1", deptName: "품질", yearMonth: "2026-06" }),
       mkParsed({ code: "A10", deptName: "생산", yearMonth: "2026-05" })],
      deptMap, codeMap,
    );
    expect(r.resolved).toHaveLength(2);
    expect(r.rejected).toEqual([]);
    expect(r.months).toEqual(["2026-05", "2026-06"]);
    expect(r.resolved[0].deptId).toBe("d-q");
    expect(r.resolved[0].codeId).toBe("c-p1");
  });

  it("부서 미존재 → DEPT_NOT_FOUND 반려(집계 제외)", () => {
    const r = resolveCostEntries([mkParsed({ deptName: "설비" })], deptMap, codeMap);
    expect(r.resolved).toHaveLength(0);
    expect(r.rejected[0].reason).toContain("DEPT_NOT_FOUND");
  });

  it("코드 미존재 → CODE_NOT_FOUND 반려", () => {
    const r = resolveCostEntries([mkParsed({ code: "Z9" })], deptMap, codeMap);
    expect(r.resolved).toHaveLength(0);
    expect(r.rejected[0].reason).toContain("CODE_NOT_FOUND");
  });
});

describe("buildCostWorkbook 왕복", () => {
  const row: CostEntryRow = {
    id: "e1", plantId: "p1", deptId: "d1", codeId: "c1",
    occurredOn: new Date(Date.UTC(2026, 5, 9)), yearMonth: "2026-06", detail: "d",
    hours: 2, headcount: 3, rate: 4, materialCost: 10, outsourceCost: 0, travelCost: 5,
    feeCost: 0, disposalCost: 0, etcCost: 1, writerName: null,
    productGroupId: null, pafProblemId: null, pafAreaId: null, pafFailureId: null,
    code: { code: "P1", name: "예방", category: "P" }, dept: { name: "품질" },
  };

  it("직렬화 행 → xlsx → 재파싱 합계열 보존", () => {
    const bytes = buildCostWorkbook([serializeCostEntry(row)]);
    const wb = XLSX.read(bytes, { type: "array" });
    const ws = wb.Sheets["품질비용"];
    const json = XLSX.utils.sheet_to_json<Record<string, number | string>>(ws);
    expect(json).toHaveLength(1);
    expect(json[0]["합계(천원)"]).toBe(40); // labor24+자재10+출장5+기타1
    expect(json[0]["인건비(천원)"]).toBe(24);
    expect(json[0]["Code"]).toBe("P1");
  });
});

// 픽스처가 있으면 파서→직렬화→export→재파싱 총합이 26,236.435인지 왕복 확인
const DATA_DIR = path.resolve(__dirname, "../data");
const xlsx = fs.existsSync(DATA_DIR)
  ? fs.readdirSync(DATA_DIR).find((f) => f.toLowerCase().endsWith(".xlsx") && !f.includes(".orig"))
  : undefined;
const d = xlsx ? describe : describe.skip;

d(`Export 왕복 실측 [${xlsx ?? "skip"}]`, () => {
  it("파서→export→재파싱 합계 = 26,236.435", () => {
    const buf = fs.readFileSync(path.join(DATA_DIR, xlsx!));
    const parsed = parseWorkbook(buf);
    // 파서 행을 직렬화 형태로 변환(id·조인은 더미 — 계산은 category/수치만 사용)
    const serialized = parsed.entries.map((e, i) =>
      serializeCostEntry({
        id: `e${i}`, plantId: "p", deptId: "d", codeId: "c",
        occurredOn: e.occurredOn, yearMonth: e.yearMonth, detail: e.detail,
        hours: e.hours, headcount: e.headcount, rate: e.rate,
        materialCost: e.materialCost, outsourceCost: e.outsourceCost, travelCost: e.travelCost,
        feeCost: e.feeCost, disposalCost: e.disposalCost, etcCost: e.etcCost, writerName: e.writerName,
        productGroupId: null, pafProblemId: null, pafAreaId: null, pafFailureId: null,
        code: { code: e.code, name: e.code, category: e.category }, dept: { name: e.deptName },
      }),
    );
    const bytes = buildCostWorkbook(serialized);
    const wb = XLSX.read(bytes, { type: "array" });
    const json = XLSX.utils.sheet_to_json<Record<string, number>>(wb.Sheets["품질비용"]);
    const roundTripTotal = json.reduce((a, r) => a + Number(r["합계(천원)"]), 0);
    expect(roundTripTotal).toBeCloseTo(26236.435, 2);

    // 교차검증: 직렬화 total 합 = category 집계 total
    const cum = sumByCategory(serialized.map<CostLike>((s) => ({
      category: s.category, hours: s.hours, headcount: s.headcount, rate: s.rate,
      materialCost: s.materialCost, outsourceCost: s.outsourceCost, travelCost: s.travelCost,
      feeCost: s.feeCost, disposalCost: s.disposalCost, etcCost: s.etcCost,
    })));
    expect(cum.total).toBeCloseTo(26236.435, 2);
  });
});
