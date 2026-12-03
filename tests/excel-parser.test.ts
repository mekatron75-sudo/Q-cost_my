/**
 * tests/excel-parser.test.ts
 * 역할: v7 파서(lib/excel.ts) 규칙 단위검증 — 합성 워크북으로 반려/스킵/집계 규칙을 픽스처 없이 검증.
 * 연결: lib/excel.ts / 규칙: ERD_실데이터연계 §2 + 사용자 결정(분류≠Code → 반려)
 * ✅할것: 각 규칙을 최소 합성 시트로 독립 검증.
 * ⛔말것: 파싱 로직 복제 금지.
 * 최근변경: 2026-07-15 Phase 2b — 불일치 반려 규칙 등 합성 검증 추가.
 */
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { parseWorkbook } from "@/lib/excel";

// 부서_입력 시트 1장짜리 워크북 버퍼 생성 (헤더 4행, 데이터 5행~).
function makeDeptWorkbook(dataRows: (unknown[])[]): Uint8Array {
  const H = ["", "No", "발생일", "부서", "분류", "Code", "항목", "상세내용",
    "투입시간(Hr)", "투입인원(명)", "임률(천원/Hr)", "인건비(천원)",
    "자재비(천원)", "외주비(천원)", "출장비(천원)", "수수료(천원)", "폐기비(천원)", "기타(천원)", "합계(천원)"];
  const aoa: unknown[][] = [
    ["", "MEGC 당진공장 - 품질"],            // row1 title
    ["", "작성월:", new Date(Date.UTC(2026, 0, 31)), "", "작성자:", "홍길동"], // row2 meta
    [],                                      // row3
    H,                                       // row4 header
    ...dataRows,                             // row5+
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "품질_입력");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

// 열 위치 맞춘 데이터 행 생성: 발생일(C)·부서(D)·분류(E)·Code(F)·상세(H)·출장(O=index14)
function row(opts: { date?: Date; dept?: string; label?: string; code?: string; detail?: string; travel?: number }): unknown[] {
  const a = new Array(19).fill("");
  a[1] = 1;                    // B No
  if (opts.date) a[2] = opts.date;   // C 발생일
  a[3] = opts.dept ?? "품질";  // D 부서
  a[4] = opts.label ?? "";     // E 분류
  a[5] = opts.code ?? "";      // F Code
  a[7] = opts.detail ?? "x";   // H 상세
  if (opts.travel != null) a[14] = opts.travel; // O 출장비
  return a;
}

describe("파서 규칙 — 합성 워크북", () => {
  it("분류(E)↔Code(F) 불일치 → 반려(CATEGORY_MISMATCH), 정상행만 집계", () => {
    const buf = makeDeptWorkbook([
      row({ date: new Date(Date.UTC(2026, 0, 10)), label: "평가비용", code: "A1", travel: 100 }), // 정상
      row({ date: new Date(Date.UTC(2026, 0, 11)), label: "내부실패", code: "P1", travel: 50 }),  // 불일치
    ]);
    const p = parseWorkbook(buf);
    expect(p.entries).toHaveLength(1);
    expect(p.entries[0].code).toBe("A1");
    expect(p.rejected).toHaveLength(1);
    expect(p.rejected[0].reason).toContain("CATEGORY_MISMATCH");
    expect(p.rejected[0].row).toBe(6);
  });

  it("템플릿 기본 끝(54행) 아래로 추가된 행(55행~)도 누락 없이 집계", () => {
    // 데이터 5행~57행 = 53행. 54행까지만 읽으면 마지막 3행이 무경고 누락됨(2026-11 실데이터 회귀)
    const rows = Array.from({ length: 53 }, (_, i) =>
      row({ date: new Date(Date.UTC(2026, 10, 15)), label: "내부실패", code: "IF5", detail: `r${i + 5}`, travel: 1 }));
    const p = parseWorkbook(makeDeptWorkbook(rows));
    expect(p.rejected).toHaveLength(0);
    expect(p.entries).toHaveLength(53);
    expect(p.entries.map((e) => e.detail)).toContain("r57");
  });

  it("발생일 없음 + 금액 없음 → 빈 템플릿 SKIP(반려 아님)", () => {
    const buf = makeDeptWorkbook([
      row({ code: "", label: "" }), // 완전 빈 행(발생일·금액·코드 없음)
    ]);
    const p = parseWorkbook(buf);
    expect(p.entries).toHaveLength(0);
    expect(p.rejected).toHaveLength(0);
  });

  it("발생일 없음 + 금액 있음 → DATE_REQUIRED 반려", () => {
    const buf = makeDeptWorkbook([
      row({ code: "A1", label: "평가비용", travel: 30 }), // 발생일 공란인데 출장 30
    ]);
    const p = parseWorkbook(buf);
    expect(p.entries).toHaveLength(0);
    expect(p.rejected[0]?.reason).toBe("DATE_REQUIRED");
  });

  it("Code 공란 → CODE_MISSING 반려", () => {
    const buf = makeDeptWorkbook([
      row({ date: new Date(Date.UTC(2026, 1, 1)), label: "평가비용", code: "", travel: 10 }),
    ]);
    const p = parseWorkbook(buf);
    expect(p.rejected[0]?.reason).toBe("CODE_MISSING");
  });

  it("yearMonth는 발생일 기준(작성월 무시)", () => {
    const buf = makeDeptWorkbook([
      row({ date: new Date(Date.UTC(2026, 5, 15)), label: "평가비용", code: "A1", travel: 10 }),
    ]);
    const p = parseWorkbook(buf);
    expect(p.entries[0].yearMonth).toBe("2026-06");
    expect(p.entries[0].writerName).toBe("홍길동");
  });
});
