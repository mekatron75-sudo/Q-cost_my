/**
 * lib/export/masterExport.ts — 마스터(rate·code) xlsx 워크북 생성 (Phase 12a)
 * 역할: rates(기밀 2시트·CONFIDENTIAL)·codes(체계 참조) 워크북 바이트. 디자인규칙 §5 서식(B2 시작·헤더·숫자 #,##0.###)
 * 연결: app/api/rates/export·codes/export / lib/excel.parseRates(왕복 재Import 호환: B=Code·C=항목·D=단가) / SheetJS
 * ✅할것: rates 값은 group별 2시트, 1행 CONFIDENTIAL 배너, 숫자 서식. codes는 원본 컬럼(분류/Code/항목/정의/산출식/주기/담당)
 * ⛔말것: 여기서 DB·계산 재구현 금지(입력은 이미 조회된 행). 파일 저장 금지(바이트 반환만). 중복 시트 빌더 금지(tableSheet 공용)
 * 최근변경: 2026-07-16 Phase 12a 최초 작성
 * 비고: 셀 채움·글꼴색·굵기(.s)는 SheetJS 커뮤니티 writer가 무시 — 서식 의도는 .s로 보존(향후 xlsx-js-style 호환), 숫자서식(.z)·구조·CONFIDENTIAL 텍스트는 적용됨.
 */
import * as XLSX from "xlsx";

const NUMFMT = "#,##0.###"; // 디자인규칙 §5 숫자 서식(.z — 커뮤니티 적용됨)
// 서식 의도(디자인규칙 §5) — 커뮤니티 writer는 무시하나 문서화·향후 호환 위해 보존
const THIN = { style: "thin", color: { rgb: "BFBFBF" } };
const HEADER_STYLE = {
  fill: { patternType: "solid", fgColor: { rgb: "1F4E79" } },
  font: { color: { rgb: "FFFFFF" }, bold: true },
  border: { top: THIN, bottom: THIN, left: THIN, right: THIN },
};
const CONF_STYLE = { font: { color: { rgb: "FF0000" }, bold: true, sz: 12 } };
const CELL_BORDER = { border: { top: THIN, bottom: THIN, left: THIN, right: THIN } };

type Cell = string | number | null;

/** 표를 B2부터 배치한 워크시트(1행=선택적 CONFIDENTIAL 배너, 2행=헤더, 3행~=데이터). 숫자는 #,##0.### 서식. */
function tableSheet(headers: string[], rows: Cell[][], confidential: boolean): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  const c0 = 1; // 열 B (0-based)
  const maxCol = c0 + headers.length - 1;

  if (confidential) {
    ws[XLSX.utils.encode_cell({ r: 0, c: c0 })] = { t: "s", v: "CONFIDENTIAL", s: CONF_STYLE };
  }
  headers.forEach((h, i) => {
    ws[XLSX.utils.encode_cell({ r: 1, c: c0 + i })] = { t: "s", v: h, s: HEADER_STYLE };
  });
  rows.forEach((row, ri) => {
    row.forEach((val, ci) => {
      if (val === null || val === undefined || val === "") return;
      const addr = XLSX.utils.encode_cell({ r: 2 + ri, c: c0 + ci });
      ws[addr] = typeof val === "number"
        ? { t: "n", v: val, z: NUMFMT, s: CELL_BORDER }
        : { t: "s", v: String(val), s: CELL_BORDER };
    });
  });
  const lastRow = Math.max(1, 1 + rows.length); // 헤더행 최소 포함
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 1 + Math.max(rows.length, 1), c: maxCol } });
  void lastRow;
  return ws;
}

export interface RateExportItem {
  group: "S" | "CONTAINER";
  code: string;
  name: string;
  value: number | null;
  unit: string | null;
  note: string | null;
}

/** 시트명(왕복 재Import는 이 시트를 `임률_단가표(참조)`로 개명해 투입). */
export const RATE_SHEET_STANDARD = "기준표";
export const RATE_SHEET_CONTAINER = "공정별 용기단가";
const RATE_HEADERS = ["Code", "항목", "단가", "단위", "비고"];

/** rates → 2시트 워크북(기준표 S·공정별 용기단가 CONTAINER). 각 시트 1행 CONFIDENTIAL. */
export function buildRatesWorkbook(items: RateExportItem[]): Uint8Array {
  const toRows = (arr: RateExportItem[]): Cell[][] =>
    arr.map((i) => [i.code, i.name, i.value, i.unit ?? "", i.note ?? ""]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, tableSheet(RATE_HEADERS, toRows(items.filter((i) => i.group === "S")), true), RATE_SHEET_STANDARD);
  XLSX.utils.book_append_sheet(wb, tableSheet(RATE_HEADERS, toRows(items.filter((i) => i.group === "CONTAINER")), true), RATE_SHEET_CONTAINER);
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export interface CodeExportItem {
  category: string;
  code: string;
  name: string;
  definition: string | null;
  formula: string | null;
  cycle: "MONTHLY" | "HALF" | "CASE";
  ownerDept: string | null;
}

const CYCLE_LABEL: Record<CodeExportItem["cycle"], string> = { MONTHLY: "월", HALF: "반기", CASE: "건" };
const CODE_HEADERS = ["분류", "Code", "항목", "정의", "산출식", "주기", "담당"];

/** codes → 단일 시트 워크북(체계(참조) 원본 컬럼). CONFIDENTIAL 없음. */
export function buildCodesWorkbook(codes: CodeExportItem[]): Uint8Array {
  const rows: Cell[][] = codes.map((c) => [
    c.category, c.code, c.name, c.definition ?? "", c.formula ?? "", CYCLE_LABEL[c.cycle], c.ownerDept ?? "",
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, tableSheet(CODE_HEADERS, rows, false), "체계(참조)");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}
