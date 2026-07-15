/**
 * lib/export/analyticsExport.ts — 분석군(trend·dept·paf) xlsx 워크북 생성
 * 역할: 서버 집계 결과를 xlsx 바이트로. 각 Export 라우트 공용(계산은 lib/calc/agg가 이미 수행)
 * 연결: app/api/trend/export·analytics/dept/export·analytics/paf/export / lib/calc/agg 타입 / SheetJS
 * ✅할것: 입력은 이미 집계된 배열(계산 재구현 금지), 단위 천원, 헤더 한글
 * ⛔말것: 파일 저장 금지(바이트 반환만)
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
import * as XLSX from "xlsx";
import type { TrendRow, DeptRow, PafResult } from "@/lib/calc/agg";

function wb(sheet: string, records: Record<string, unknown>[]): Uint8Array {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(records), sheet);
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

export function buildTrendWorkbook(rows: TrendRow[]): Uint8Array {
  return wb("월별추이", rows.map((t) => ({
    "월": t.yearMonth, "평가비용(A)": t.A, "예방비용(P)": t.P,
    "내부실패(IF)": t.IF, "외부실패(EF)": t.EF, "합계": t.total,
  })));
}

export function buildDeptWorkbook(rows: DeptRow[]): Uint8Array {
  return wb("부서별", rows.map((d) => ({
    "부서": d.dept, "평가비용(A)": d.A, "예방비용(P)": d.P,
    "내부실패(IF)": d.IF, "외부실패(EF)": d.EF, "합계": d.total,
  })));
}

export function buildPafWorkbook(paf: PafResult): Uint8Array {
  const records = paf.monthly.map((m) => ({
    "월": m.yearMonth, "적합비용(A+P)": m.conformance, "실패비용(IF+EF)": m.failure, "합계": m.total,
  }));
  records.push({
    "월": "합계", "적합비용(A+P)": paf.summary.conformance,
    "실패비용(IF+EF)": paf.summary.failure, "합계": paf.summary.total,
  });
  return wb("PAF구조", records);
}
