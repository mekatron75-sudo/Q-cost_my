/**
 * tests/master-export.test.ts
 * 역할: 마스터 Export 워크북(lib/export/masterExport) 단위 검증 — 2시트·CONFIDENTIAL·컬럼·숫자서식·왕복 파싱.
 * 연결: lib/export/masterExport(buildRatesWorkbook·buildCodesWorkbook) / lib/excel(parseWorkbook) / SheetJS
 * ✅할것: 서버 없이 바이트 생성→XLSX.read 검증. rates는 시트 개명(임률_단가표(참조)) 후 parseWorkbook 왕복.
 * ⛔말것: 실 DB·서버 접근 금지(순수).
 * 최근변경: 2026-07-16 Phase 12a 최초 작성.
 */
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildRatesWorkbook,
  buildCodesWorkbook,
  RATE_SHEET_STANDARD,
  RATE_SHEET_CONTAINER,
  type RateExportItem,
  type CodeExportItem,
} from "@/lib/export/masterExport";
import { parseWorkbook } from "@/lib/excel";

const RATES: RateExportItem[] = [
  { group: "S", code: "S6", name: "기술직 임률", value: 23, unit: "천원/Hr", note: null },
  { group: "S", code: "S7", name: "관리직 임률", value: 27, unit: "천원/Hr", note: "비고" },
  { group: "CONTAINER", code: "S10-1", name: "용기A 단가", value: 0.0025, unit: "천원", note: null },
];

const CODES: CodeExportItem[] = [
  { category: "A", code: "A1", name: "시험/검사 설비 감가상각비", definition: "정의", formula: "식", cycle: "MONTHLY", ownerDept: "생산/품질" },
  { category: "P", code: "P9", name: "예방항목", definition: null, formula: null, cycle: "HALF", ownerDept: null },
];

describe("buildRatesWorkbook", () => {
  const wb = XLSX.read(buildRatesWorkbook(RATES), { cellNF: true });

  it("시트 2개(기준표·공정별 용기단가)", () => {
    expect(wb.SheetNames).toEqual([RATE_SHEET_STANDARD, RATE_SHEET_CONTAINER]);
  });

  it("각 시트 1행(B1)에 CONFIDENTIAL 배너", () => {
    expect(wb.Sheets[RATE_SHEET_STANDARD]["B1"]?.v).toBe("CONFIDENTIAL");
    expect(wb.Sheets[RATE_SHEET_CONTAINER]["B1"]?.v).toBe("CONFIDENTIAL");
  });

  it("헤더는 B2부터(Code·항목·단가·단위·비고)", () => {
    const s = wb.Sheets[RATE_SHEET_STANDARD];
    expect([s["B2"]?.v, s["C2"]?.v, s["D2"]?.v, s["E2"]?.v, s["F2"]?.v]).toEqual(["Code", "항목", "단가", "단위", "비고"]);
  });

  it("데이터 B3부터·S/CONTAINER 분리·단가 숫자서식(#,##0.###)", () => {
    const s = wb.Sheets[RATE_SHEET_STANDARD];
    expect(s["B3"]?.v).toBe("S6");
    expect(s["C3"]?.v).toBe("기술직 임률");
    expect(s["D3"]?.v).toBe(23);
    expect(s["D3"]?.z).toBe("#,##0.###");
    // CONTAINER는 다른 시트에만
    expect(wb.Sheets[RATE_SHEET_CONTAINER]["B3"]?.v).toBe("S10-1");
  });

  it("왕복: 기준표 시트를 '임률_단가표(참조)'로 개명 후 parseWorkbook 재파싱", () => {
    const src = XLSX.read(buildRatesWorkbook(RATES));
    const imp = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(imp, src.Sheets[RATE_SHEET_STANDARD], "임률_단가표(참조)");
    const bytes = XLSX.write(imp, { type: "array", bookType: "xlsx" }) as Uint8Array;
    const parsed = parseWorkbook(bytes);
    const s6 = parsed.rates.find((r) => r.code === "S6");
    expect(s6).toBeTruthy();
    expect(s6?.name).toBe("기술직 임률");
    expect(s6?.value).toBe(23);
    expect(s6?.group).toBe("S");
  });
});

describe("buildCodesWorkbook", () => {
  const wb = XLSX.read(buildCodesWorkbook(CODES));
  const sheet = wb.Sheets["체계(참조)"];

  it("단일 시트(체계(참조))·CONFIDENTIAL 없음", () => {
    expect(wb.SheetNames).toEqual(["체계(참조)"]);
    expect(sheet["B1"]?.v).not.toBe("CONFIDENTIAL");
  });

  it("헤더 B2부터(분류/Code/항목/정의/산출식/주기/담당)", () => {
    expect([sheet["B2"]?.v, sheet["C2"]?.v, sheet["D2"]?.v, sheet["E2"]?.v, sheet["F2"]?.v, sheet["G2"]?.v, sheet["H2"]?.v])
      .toEqual(["분류", "Code", "항목", "정의", "산출식", "주기", "담당"]);
  });

  it("주기 라벨(월/반기/건) 매핑", () => {
    expect(sheet["B3"]?.v).toBe("A");
    expect(sheet["C3"]?.v).toBe("A1");
    expect(sheet["G3"]?.v).toBe("월"); // MONTHLY
    expect(sheet["G4"]?.v).toBe("반기"); // HALF
  });
});
