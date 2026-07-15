/**
 * lib/export/costExport.ts
 * 역할: DB 조회한 CostEntry(직렬화·계산 포함)를 xlsx 워크북 바이트로 생성. Export 라우트·왕복검증 공용
 * 연결: app/api/cost-entries/export/route.ts / lib/serialize/costEntry(SerializedCostEntry) / SheetJS
 * ✅할것: 인건비·합계는 계산열로 포함(표시용), 헤더는 부서_입력 실측 컬럼명 계열. 단위 천원
 * ⛔말것: 여기서 DB·계산엔진 재구현 금지(입력은 이미 직렬화된 행). 파일 저장 금지(바이트 반환만)
 * 최근변경: 2026-07-15 Phase 4b 최초 작성
 */
import * as XLSX from "xlsx";
import type { SerializedCostEntry } from "@/lib/serialize/costEntry";

/** 한 행 → 엑셀 레코드(헤더 한글, 실측 부서_입력 컬럼 순서). */
function toRecord(e: SerializedCostEntry): Record<string, string | number | null> {
  return {
    "발생일": e.occurredOn,
    "부서": e.deptName,
    "분류": e.category,
    "Code": e.code,
    "항목": e.codeName,
    "상세내용": e.detail,
    "투입시간(Hr)": e.hours,
    "투입인원(명)": e.headcount,
    "임률(천원/Hr)": e.rate,
    "인건비(천원)": e.laborCost,
    "자재비": e.materialCost,
    "외주비": e.outsourceCost,
    "출장비": e.travelCost,
    "수수료": e.feeCost,
    "폐기비": e.disposalCost,
    "기타": e.etcCost,
    "합계(천원)": e.total,
  };
}

export const COST_EXPORT_HEADERS = [
  "발생일", "부서", "분류", "Code", "항목", "상세내용",
  "투입시간(Hr)", "투입인원(명)", "임률(천원/Hr)", "인건비(천원)",
  "자재비", "외주비", "출장비", "수수료", "폐기비", "기타", "합계(천원)",
];

/** 직렬화 행들 → xlsx 바이트(단일 시트 "품질비용"). */
export function buildCostWorkbook(rows: SerializedCostEntry[]): Uint8Array {
  const ws = XLSX.utils.json_to_sheet(rows.map(toRecord), { header: COST_EXPORT_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "품질비용");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}
