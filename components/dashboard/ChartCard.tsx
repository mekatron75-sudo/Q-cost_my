/**
 * components/dashboard/ChartCard.tsx
 * 역할: Chart.js 래퍼 카드 — 테마 팔레트 구독(kpi:theme-changed 시 재렌더), 공통 축·범례 스타일
 * 연결: 화면1 차트 7종 ← 이 컴포넌트 ← lib/theme.ts(THEME_COLORS)
 * ✅할것: 범례 하단·축 --dim·그리드 --line·금액 축 $K/$M(디자인규칙.md 차트 공통), 로딩 스켈레톤
 * ⛔말것: HEX 하드코딩 금지(THEME_COLORS만), 차트에서 데이터 재집계 금지
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useEffect, useRef } from "react";
import Chart from "chart.js/auto";
import type { ChartConfiguration } from "chart.js";
import { THEME_COLORS, isThemeName, type ThemeName } from "@/lib/theme";
import { THEME_CHANGED_EVENT } from "@/components/layout/ActionBar";

export type ThemeColorSet = (typeof THEME_COLORS)[ThemeName];

export function currentTheme(): ThemeName {
  if (typeof document === "undefined") return "blue";
  const t = document.documentElement.dataset.theme ?? "blue";
  return isThemeName(t) ? t : "blue";
}

interface ChartCardProps {
  title: string;
  height?: number;
  /** 테마 색상을 받아 Chart.js 설정 생성. null 반환 시 로딩 스켈레톤 유지 */
  build: ((c: ThemeColorSet) => ChartConfiguration) | null;
  /** grid-column 등 배치용 */
  className?: string;
}

export default function ChartCard({ title, height = 240, build, className }: ChartCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    function render() {
      chartRef.current?.destroy();
      chartRef.current = null;
      const b = buildRef.current;
      const canvas = canvasRef.current;
      if (!b || !canvas) return;

      const c = THEME_COLORS[currentTheme()];
      const config = b(c);
      // 차트 공통 스타일 주입: 범례 하단, 축 --dim, 그리드 --line
      config.options = {
        responsive: true,
        maintainAspectRatio: false,
        ...config.options,
        plugins: {
          ...config.options?.plugins,
          legend: {
            position: "bottom",
            labels: { color: c.dim, boxWidth: 10, font: { size: 12 } },
            ...config.options?.plugins?.legend,
          },
        },
      };
      if (config.options.scales) {
        for (const scale of Object.values(config.options.scales)) {
          if (!scale) continue;
          scale.ticks = { color: c.dim, font: { size: 12 }, ...scale.ticks };
          scale.grid = { color: c.line, ...scale.grid };
        }
      }
      chartRef.current = new Chart(canvas, config);
    }

    render();
    window.addEventListener(THEME_CHANGED_EVENT, render);
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, render);
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [build]);

  return (
    <div className={`card pb-3 ${className ?? ""}`}>
      <div className="card-title">{title}</div>
      <div className="relative mt-2 px-3" style={{ height }}>
        {build === null && <div className="skeleton absolute inset-x-3 inset-y-0" />}
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}
