/**
 * lib/export/reportExport.ts — 월간 리포트 xlsx(3시트: 요약·월별추이·건별) 생성
 * 역할: 대시보드 집계 + 금월 건별을 xlsx 바이트로. Export 라우트·검증 공용
 * 연결: app/api/report/monthly/export / lib/calc/agg(DashboardResult) / lib/serialize/costEntry(SerializedCostEntry)
 * ✅할것: 요약=DASHBOARD 1번표(분류별 금월/누적/목표), 추이=12개월, 건별=금월 원장. 단위 천원
 * ⛔말것: 계산 재구현 금지(입력은 이미 집계·직렬화됨), 파일 저장 금지(바이트 반환만)
 * 최근변경: 2026-07-15 Phase 6 최초 작성
 */
import * as XLSX from "xlsx";
import type { DashboardResult, Category } from "@/lib/calc/agg";
import type { SerializedCostEntry } from "@/lib/serialize/costEntry";

const CATS: Category[] = ["A", "P", "IF", "EF"];
const CAT_LABEL: Record<Category, string> = { A: "평가비용(A)", P: "예방비용(P)", IF: "내부실패(IF)", EF: "외부실패(EF)" };

export function buildReportWorkbook(dash: DashboardResult, monthRows: SerializedCostEntry[]): Uint8Array {
  const wb = XLSX.utils.book_new();

  // 1) 요약 (DASHBOARD 1번 표)
  const summary = CATS.map((c) => ({
    "분류": CAT_LABEL[c],
    "금월 금액(천원)": dash.month[c],
    "금월 비율(%)": dash.month.ratio[c],
    "누적 금액(천원)": dash.cumulative[c],
    "누적 비율(%)": dash.cumulative.ratio[c],
    "목표 금액(천원)": dash.target.amounts[c],
    "목표 비율(%)": dash.target.ratioPct[c],
  }));
  summary.push({
    "분류": "합계",
    "금월 금액(천원)": dash.month.total, "금월 비율(%)": dash.month.ratio.total,
    "누적 금액(천원)": dash.cumulative.total, "누적 비율(%)": dash.cumulative.ratio.total,
    "목표 금액(천원)": dash.target.amounts.total, "목표 비율(%)": dash.target.ratioPct.total,
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "요약");

  // 2) 월별추이
  const trend = dash.trend.map((t) => ({
    "월": t.yearMonth, "평가비용(A)": t.A, "예방비용(P)": t.P,
    "내부실패(IF)": t.IF, "외부실패(EF)": t.EF, "합계": t.total,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trend), "월별추이");

  // 3) 건별(금월)
  const detail = monthRows.map((e) => ({
    "발생일": e.occurredOn, "부서": e.deptName, "분류": e.category, "Code": e.code, "항목": e.codeName,
    "상세내용": e.detail, "인건비(천원)": e.laborCost, "합계(천원)": e.total,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail.length ? detail : [{ "발생일": "", "합계(천원)": 0 }]), "건별");

  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}
