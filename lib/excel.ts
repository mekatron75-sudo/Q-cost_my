/**
 * lib/excel.ts
 * 역할: v7 엑셀 파서(정본) — 부서_입력 6시트→CostEntry, 매출_입력→MonthlySales, 체계(참조)→QcostCode. ERD_실데이터연계 §2~4 규칙 그대로.
 * 연결: /api/cost-entries/import·/api/sales/import·/api/codes(Import) (Phase 4~5) / 검증: tests/excel-v7.test.ts
 * ✅할것: 발생일 기준 yearMonth 파생, category=Code(F). 분류(E)↔Code 불일치 시 자동 우선 없이 반려(rejected). 빈 템플릿 행 SKIP, 계산값(L·S)은 검증만
 * ⛔말것: DB 접근 금지(순수 파싱). dept/code의 DB id 해석은 Import 라우트(Phase 4) 책임. 계산값 저장 금지.
 * 최근변경: 2026-12-03 부서시트 데이터 행을 고정 54행이 아닌 시트 사용범위 끝까지 읽음(55행 이후 입력분 무경고 누락 수정)
 */
import * as XLSX from "xlsx";
import type { Category } from "@/lib/calc/formulas";
import { laborCost, entryTotal } from "@/lib/calc/formulas";

export type Cycle = "MONTHLY" | "HALF" | "CASE";

export interface ParsedCostEntry {
  sheet: string;
  rowNo: number; // 엑셀 행번호(1-based)
  deptName: string;
  code: string;
  category: Category; // Code 앞글자에서 파생(Code 우선)
  sheetCategory: string | null; // E열 원문(검증용)
  occurredOn: Date;
  yearMonth: string; // YYYY-MM
  detail: string;
  hours: number | null;
  headcount: number | null;
  rate: number | null;
  materialCost: number;
  outsourceCost: number;
  travelCost: number;
  feeCost: number;
  disposalCost: number;
  etcCost: number;
  writerName: string | null;
  excelLabor: number | null; // L열(검증용)
  excelTotal: number | null; // S열(검증용)
}

export interface ParsedSales {
  month: number; // 1~12
  amount: number;
}

export interface ParsedCode {
  category: Category;
  code: string;
  name: string;
  definition: string | null;
  formula: string | null;
  cycle: Cycle;
  ownerDept: string | null;
}

export interface ParsedRate {
  group: "S" | "CONTAINER"; // 기준(S1~S13) | 공정별 용기단가(S10-x)
  code: string; // S1…S13, S10-1…
  name: string; // C열 구분/품목
  value: number | null; // D열 적용값("右記 참조" 등 비숫자 → null)
  note: string | null; // E내용/F비고 병합
}

export interface ParseWarning {
  sheet: string;
  row: number;
  type: string; // CATEGORY_MISMATCH | LABOR_MISMATCH | TOTAL_MISMATCH
  message: string;
}

export interface ParseReject {
  sheet: string;
  row: number;
  reason: string; // DATE_REQUIRED | CODE_MISSING | CODE_BAD_PREFIX
}

export interface WorkbookParse {
  entries: ParsedCostEntry[];
  sales: ParsedSales[];
  codes: ParsedCode[];
  rates: ParsedRate[];
  warnings: ParseWarning[];
  rejected: ParseReject[];
}

// ── 셀 접근 유틸 ──────────────────────────────────────────────
const COL: Record<string, number> = {
  B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, H: 7, I: 8, J: 9, K: 10,
  L: 11, M: 12, N: 13, O: 14, P: 15, Q: 16, R: 17, S: 18,
};

function cell(ws: XLSX.WorkSheet, col: string, row1: number): unknown {
  const addr = XLSX.utils.encode_cell({ c: COL[col], r: row1 - 1 });
  const c = ws[addr];
  return c ? c.v : undefined;
}

/** 숫자 파싱: 빈값/비숫자 → null */
function num(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const x = typeof v === "string" ? Number(v.replace(/,/g, "").trim()) : Number(v);
  return Number.isFinite(x) ? x : null;
}
/** 비용 필드: 빈값 → 0 */
const cost = (v: unknown): number => num(v) ?? 0;

function str(v: unknown): string {
  if (v === undefined || v === null) return "";
  return String(v).replace(/\s+/g, " ").trim();
}

/** 엑셀 셀값(Date | 엑셀시리얼 number | 문자열) → Date | null */
function toDate(v: unknown): Date | null {
  if (v instanceof Date) return v;
  if (typeof v === "number") {
    const d = XLSX.SSF ? XLSX.SSF.parse_date_code(v) : null;
    if (d) return new Date(Date.UTC(d.y, d.m - 1, d.d));
    return null;
  }
  if (typeof v === "string" && v.trim()) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : new Date(t);
  }
  return null;
}

function yearMonthOf(d: Date): string {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** Code 앞글자 → category (IF/EF는 I/E, A/P는 그대로). 미지원 접두 → null */
function categoryFromCode(code: string): Category | null {
  const c = code.trim().toUpperCase();
  if (c.startsWith("IF")) return "IF";
  if (c.startsWith("EF")) return "EF";
  if (c.startsWith("A")) return "A";
  if (c.startsWith("P")) return "P";
  return null;
}

/** E열 분류 텍스트 → category (검증 비교용) */
function categoryFromLabel(label: string): Category | null {
  if (label.includes("평가")) return "A";
  if (label.includes("예방")) return "P";
  if (label.includes("내부실패")) return "IF";
  if (label.includes("외부실패")) return "EF";
  return null;
}

const CYCLE_MAP: Record<string, Cycle> = { 월: "MONTHLY", 반기: "HALF", 건: "CASE" };

// ── 부서_입력 6시트 → CostEntry ──────────────────────────────
const DEPT_SHEET_RE = /_입력$/;
const DATA_START = 5;
/** v7 템플릿 기본 끝 행 — 실제로는 시트 사용범위(!ref) 끝 행까지 읽는다(템플릿 아래로 추가된 행 누락 방지) */
const DATA_END = 54;

function parseCostSheet(
  ws: XLSX.WorkSheet,
  sheet: string,
  out: WorkbookParse,
): void {
  const writerName = str(cell(ws, "F", 2)) || null;
  const deptFromSheet = sheet.replace(DEPT_SHEET_RE, ""); // "품질_입력" → "품질"

  const lastRow = ws["!ref"] ? Math.max(DATA_END, XLSX.utils.decode_range(ws["!ref"]).e.r + 1) : DATA_END;
  for (let r = DATA_START; r <= lastRow; r++) {
    const dateRaw = cell(ws, "C", r);
    const occurredOn = toDate(dateRaw);
    const material = cost(cell(ws, "M", r));
    const outsource = cost(cell(ws, "N", r));
    const travel = cost(cell(ws, "O", r));
    const fee = cost(cell(ws, "P", r));
    const disposal = cost(cell(ws, "Q", r));
    const etc = cost(cell(ws, "R", r));
    const costSum = material + outsource + travel + fee + disposal + etc;
    const code = str(cell(ws, "F", r));

    // 행 판정: 발생일 없음 + M~R 전부 0 → 빈 템플릿 SKIP
    if (!occurredOn) {
      if (costSum === 0 && !code) continue; // 완전 빈 행
      if (costSum === 0) continue; // 발생일·금액 모두 없음
      out.rejected.push({ sheet, row: r, reason: "DATE_REQUIRED" });
      continue;
    }
    if (!code) {
      out.rejected.push({ sheet, row: r, reason: "CODE_MISSING" });
      continue;
    }
    const category = categoryFromCode(code);
    if (!category) {
      out.rejected.push({ sheet, row: r, reason: "CODE_BAD_PREFIX" });
      continue;
    }

    // 분류(E)↔Code(F) 불일치 → 자동 우선 없이 반려(사용자 결정: Import에서 오류 표시 후 수정·재등록)
    const sheetCategoryLabel = str(cell(ws, "E", r)) || null;
    const labelCat = sheetCategoryLabel ? categoryFromLabel(sheetCategoryLabel) : null;
    if (labelCat && labelCat !== category) {
      out.rejected.push({
        sheet, row: r,
        reason: `CATEGORY_MISMATCH: 분류(${sheetCategoryLabel})=${labelCat} ≠ Code(${code})=${category}`,
      });
      continue;
    }

    const hours = num(cell(ws, "I", r));
    const headcount = num(cell(ws, "J", r));
    const rate = num(cell(ws, "K", r));
    const excelLabor = num(cell(ws, "L", r));
    const excelTotal = num(cell(ws, "S", r));

    const entry: ParsedCostEntry = {
      sheet, rowNo: r,
      deptName: str(cell(ws, "D", r)) || deptFromSheet,
      code, category, sheetCategory: sheetCategoryLabel,
      occurredOn, yearMonth: yearMonthOf(occurredOn),
      detail: str(cell(ws, "H", r)),
      hours, headcount, rate,
      materialCost: material, outsourceCost: outsource, travelCost: travel,
      feeCost: fee, disposalCost: disposal, etcCost: etc,
      writerName, excelLabor, excelTotal,
    };

    // 계산값 검증(저장 안 함 — 경고만)
    const calcLabor = laborCost(hours, headcount, rate);
    if (excelLabor != null && Math.abs(excelLabor - calcLabor) > 0.001) {
      out.warnings.push({ sheet, row: r, type: "LABOR_MISMATCH", message: `L=${excelLabor} ≠ 계산 ${calcLabor}` });
    }
    const calcTotal = entryTotal(entry);
    if (excelTotal != null && Math.abs(excelTotal - calcTotal) > 0.001) {
      out.warnings.push({ sheet, row: r, type: "TOTAL_MISMATCH", message: `S=${excelTotal} ≠ 계산 ${calcTotal}` });
    }

    out.entries.push(entry);
  }
}

// ── 매출_입력 → MonthlySales ─────────────────────────────────
function parseSales(ws: XLSX.WorkSheet, out: WorkbookParse): void {
  for (let r = 5; r <= 20; r++) {
    const label = str(cell(ws, "B", r));
    if (!label) continue;
    const m = /^(\d{1,2})\s*월/.exec(label);
    if (!m) continue; // "연간 합계" 등 SKIP
    const month = Number(m[1]);
    if (month < 1 || month > 12) continue;
    out.sales.push({ month, amount: cost(cell(ws, "C", r)) });
  }
}

// ── 체계(참조) → QcostCode ──────────────────────────────────
function parseCodes(ws: XLSX.WorkSheet, out: WorkbookParse): void {
  for (let r = 4; r <= 37; r++) {
    const catRaw = str(cell(ws, "B", r)).toUpperCase();
    const code = str(cell(ws, "C", r));
    if (!code) continue;
    const category = (["A", "P", "IF", "EF"].includes(catRaw) ? catRaw : categoryFromCode(code)) as Category | null;
    if (!category) continue;
    const cycleRaw = str(cell(ws, "G", r));
    out.codes.push({
      category,
      code,
      name: str(cell(ws, "D", r)) || code,
      definition: str(cell(ws, "E", r)) || null,
      formula: str(cell(ws, "F", r)) || null,
      cycle: CYCLE_MAP[cycleRaw] ?? "MONTHLY",
      ownerDept: str(cell(ws, "H", r)) || null,
    });
  }
}

// ── 임률_단가표(참조) → RateItem (기밀) ──────────────────────
// S블록(S1~S13)·공정별 용기단가(S10-x)를 B열 Code 정규식으로 일반 스캔(ERD_실데이터연계 §5).
const RATE_CODE_RE = /^S\d+(-\d+)?$/;

function parseRates(ws: XLSX.WorkSheet, out: WorkbookParse): void {
  const ref = ws["!ref"];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  const seen = new Set<string>();
  for (let r = range.s.r + 1; r <= range.e.r + 1; r++) {
    const code = str(cell(ws, "B", r));
    if (!RATE_CODE_RE.test(code) || seen.has(code)) continue;
    seen.add(code);
    const name = str(cell(ws, "C", r));
    const value = num(cell(ws, "D", r)); // "右記 참조" 등 비숫자 → null
    const note = [str(cell(ws, "E", r)), str(cell(ws, "F", r))].filter(Boolean).join(" / ") || null;
    out.rates.push({
      group: code.includes("-") ? "CONTAINER" : "S",
      code,
      name,
      value,
      note,
    });
  }
}

/** v7 워크북 전체 파싱. buf = xlsx 바이트(경로 아닌 바이트 — Windows 한글경로 이슈 회피). */
export function parseWorkbook(buf: ArrayBuffer | Uint8Array): WorkbookParse {
  const wb = XLSX.read(buf, { cellDates: true });
  const out: WorkbookParse = { entries: [], sales: [], codes: [], rates: [], warnings: [], rejected: [] };

  let matched = false;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (name === "매출_입력") { parseSales(ws, out); matched = true; }
    else if (name === "체계(참조)") { parseCodes(ws, out); matched = true; }
    else if (name === "임률_단가표(참조)") { parseRates(ws, out); matched = true; }
    else if (DEPT_SHEET_RE.test(name)) { parseCostSheet(ws, name, out); matched = true; }
    // DASHBOARD·월별추이·월별선택 → Import 안 함(계산·별도 처리)
  }
  // 시트 이름이 하나도 안 맞으면(예: 이 앱의 Export 결과물을 재-Import) 조용히 0건이 아니라 경고로 원인을 알린다
  if (!matched) {
    out.warnings.push({
      sheet: wb.SheetNames.join(", ") || "(시트 없음)",
      row: 0,
      type: "NO_RECOGNIZED_SHEET",
      message: "인식 가능한 시트가 없습니다. 부서_입력(예: 품질_입력)·매출_입력·체계(참조)·임률_단가표(참조) 형식의 v7 원본 양식 파일이 필요합니다. 이 앱에서 Export한 파일은 재-Import용이 아닙니다.",
    });
  }
  return out;
}
