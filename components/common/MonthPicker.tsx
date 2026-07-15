/**
 * components/common/MonthPicker.tsx
 * 역할: 연·월 선택 피커(입력·분석 화면 액션바) — yearMonth("2026-06") 컨텍스트 제공
 * 연결: cost·sales·trend·report·close 화면 액션바 / 후속 Phase에서 onChange로 GET 재조회
 * ✅할것: value/onChange 제어형(제어 안 하면 내부 상태), 옵션은 연도 범위·1~12월
 * ⛔말것: 여기서 데이터 조회 금지(화면이 담당), localStorage 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성(골격 — 기본값 2026-06, 실측 픽스처 기준월)
 */
"use client";

import { useState } from "react";

interface MonthPickerProps {
  /** "YYYY-MM" */
  value?: string;
  onChange?: (yearMonth: string) => void;
  minYear?: number;
  maxYear?: number;
}

const DEFAULT = "2026-06"; // v7 실측 픽스처 기준월

export default function MonthPicker({
  value,
  onChange,
  minYear = 2021,
  maxYear = 2027,
}: MonthPickerProps) {
  const [internal, setInternal] = useState(value ?? DEFAULT);
  const current = value ?? internal;
  const [y, m] = current.split("-").map((s) => parseInt(s, 10));

  const years: number[] = [];
  for (let yr = maxYear; yr >= minYear; yr--) years.push(yr);

  function emit(nextY: number, nextM: number) {
    const ym = `${nextY}-${String(nextM).padStart(2, "0")}`;
    if (value === undefined) setInternal(ym);
    onChange?.(ym);
  }

  return (
    <span className="flex items-center gap-1.5">
      <select
        className="pick"
        value={y}
        onChange={(e) => emit(parseInt(e.target.value, 10), m)}
        aria-label="연도 선택"
      >
        {years.map((yr) => (
          <option key={yr} value={yr}>
            {yr}년
          </option>
        ))}
      </select>
      <select
        className="pick"
        value={m}
        onChange={(e) => emit(y, parseInt(e.target.value, 10))}
        aria-label="월 선택"
      >
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => (
          <option key={mm} value={mm}>
            {mm}월
          </option>
        ))}
      </select>
    </span>
  );
}
