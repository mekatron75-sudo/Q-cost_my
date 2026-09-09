/**
 * tests/cost-entries-unit.test.ts
 * 역할: Phase 4a 순수 로직 검증 — zod 검증(계산필드 차단)·날짜 파생·직렬화(laborCost·total 계산)·에러 상태코드
 * 연결: lib/zod/costEntry · lib/serialize/costEntry · lib/errors (DB·next 의존 없는 부분만)
 * ✅할것: 계산필드 전송이 400으로 반려되는지, 직렬화 total이 formulas와 일치하는지 실검증
 * ⛔말것: 계산 로직 복제 금지(엔진 함수 결과와 대조)
 * 최근변경: 2026-07-15 Phase 4a 최초 작성
 */
import { describe, it, expect } from "vitest";
import { CostEntryCreate, CostEntryPatch, deriveDate } from "@/lib/zod/costEntry";
import { serializeCostEntry, type CostEntryRow } from "@/lib/serialize/costEntry";
import { entryTotal, laborCost } from "@/lib/calc/formulas";
import {
  ValidationError,
  ForbiddenError,
  MonthLockedError,
  NotFoundError,
  HttpError,
} from "@/lib/errors";

describe("CostEntryCreate zod", () => {
  const base = {
    plantId: "p1",
    deptId: "d1",
    codeId: "c1",
    occurredOn: "2026-06-15",
    detail: "테스트",
  };

  it("유효 입력 — 누락 비용필드 0·측정필드 null 기본값", () => {
    const r = CostEntryCreate.parse(base);
    expect(r.materialCost).toBe(0);
    expect(r.etcCost).toBe(0);
    expect(r.hours).toBeNull();
    expect(r.rate).toBeNull();
  });

  it("계산필드(laborCost) 전송 → 400 (strict 차단)", () => {
    expect(() => CostEntryCreate.parse({ ...base, laborCost: 100 })).toThrow();
  });
  it("계산필드(total) 전송 → 차단", () => {
    expect(() => CostEntryCreate.parse({ ...base, total: 999 })).toThrow();
  });
  it("음수 금액 → 반려", () => {
    expect(() => CostEntryCreate.parse({ ...base, materialCost: -1 })).toThrow();
  });
  it("발생일 형식 오류 → 반려", () => {
    expect(() => CostEntryCreate.parse({ ...base, occurredOn: "2026/06/15" })).toThrow();
  });
  it("필수 누락(codeId) → 반려", () => {
    const { codeId, ...noCode } = base;
    void codeId;
    expect(() => CostEntryCreate.parse(noCode)).toThrow();
  });
});

describe("CostEntryPatch zod", () => {
  it("부분 수정 허용", () => {
    expect(CostEntryPatch.parse({ detail: "수정" })).toEqual({ detail: "수정" });
  });
  it("빈 객체 → 반려(수정할 필드 없음)", () => {
    expect(() => CostEntryPatch.parse({})).toThrow();
  });
  it("계산필드 전송 → 반려", () => {
    expect(() => CostEntryPatch.parse({ laborCost: 1 })).toThrow();
  });
});

describe("deriveDate", () => {
  it("YYYY-MM-DD → UTC Date + yearMonth", () => {
    const { date, yearMonth } = deriveDate("2026-06-09");
    expect(yearMonth).toBe("2026-06");
    expect(date.getUTCFullYear()).toBe(2026);
    expect(date.getUTCMonth()).toBe(5);
    expect(date.getUTCDate()).toBe(9);
  });
});

describe("serializeCostEntry — 계산필드", () => {
  const row: CostEntryRow = {
    id: "e1",
    plantId: "p1",
    deptId: "d1",
    codeId: "c1",
    occurredOn: new Date(Date.UTC(2026, 5, 9)),
    yearMonth: "2026-06",
    detail: "d",
    hours: 2,
    headcount: 3,
    rate: 4,
    materialCost: 10,
    outsourceCost: 0,
    travelCost: 5,
    feeCost: 0,
    disposalCost: 0,
    etcCost: 1,
    writerName: "이상봉",
    productGroupId: null,
    pafProblemId: null,
    pafAreaId: null,
    pafFailureId: null,
    code: { code: "P1", name: "예방", category: "P" },
    dept: { name: "품질" },
  };

  it("laborCost = hours×headcount×rate, total = labor + 비용합", () => {
    const s = serializeCostEntry(row);
    expect(s.laborCost).toBe(laborCost(2, 3, 4)); // 24
    expect(s.total).toBe(entryTotal({ category: "P", hours: 2, headcount: 3, rate: 4, materialCost: 10, travelCost: 5, etcCost: 1 }));
    expect(s.total).toBe(24 + 10 + 5 + 1); // 40
    expect(s.category).toBe("P");
    expect(s.occurredOn).toBe("2026-06-09");
    expect(s.deptName).toBe("품질");
  });

  it("측정필드 null이면 laborCost 0", () => {
    const s = serializeCostEntry({ ...row, hours: null });
    expect(s.laborCost).toBe(0);
    expect(s.total).toBe(10 + 5 + 1);
  });
});

describe("에러 상태코드(API명세 §7)", () => {
  it("ValidationError 400 / Forbidden 403 / MonthLocked 423 / NotFound 404", () => {
    expect(new ValidationError("x")).toMatchObject({ status: 400, code: "VALIDATION" });
    expect(new ForbiddenError()).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(new MonthLockedError("2026-06")).toMatchObject({ status: 423, code: "MONTH_LOCKED" });
    expect(new NotFoundError()).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(new MonthLockedError("2026-06")).toBeInstanceOf(HttpError);
  });
});
