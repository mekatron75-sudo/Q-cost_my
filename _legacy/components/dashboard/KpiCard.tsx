/**
 * components/dashboard/KpiCard.tsx
 * 역할: KPI 카드 — 제목·큰 숫자(30px tabular)·부가 표시(전년 대비 % 등). 로딩 스켈레톤 내장
 * 연결: 화면1(/)·화면4(/overview) ← GET /api/dashboard 값
 * ✅할것: 초기 진입 시에도 자리 유지(스켈레톤) — 화면 예측성 디자인 가드
 * ⛔말것: 카드 내부에서 값 계산 금지(표시 전용)
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

interface KpiCardProps {
  title: string;
  value: string | null; // null → 로딩 스켈레톤
  /** 전년 대비 등 부가 표시. undefined면 영역만 유지("—") */
  sub?: { text: string; tone: "up" | "down" | "flat" } | null;
}

export default function KpiCard({ title, value, sub }: KpiCardProps) {
  const toneColor =
    sub?.tone === "up" ? "var(--green)" : sub?.tone === "down" ? "var(--red)" : "var(--dim)";
  return (
    <div className="card px-3.5 py-3">
      <div className="dim text-[12px] font-semibold">{title}</div>
      {value === null ? (
        <div className="skeleton mt-1.5 h-[30px] w-32" />
      ) : (
        <div className="kpi-value">{value}</div>
      )}
      <div className="mt-0.5 text-[11.5px]" style={{ color: toneColor }}>
        {sub ? sub.text : "—"}
      </div>
    </div>
  );
}
