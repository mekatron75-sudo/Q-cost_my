/**
 * components/charts/Chartjs.tsx — 공용 Chart.js 래퍼(생명주기 관리) + 테마변경 재렌더 훅
 * 역할: config 팩토리로 차트 생성/파기, deps 변경 시 재생성. 분석군 화면(trend·dept·paf·report) 공용
 * 연결: components/analytics/* / chart.js
 * ✅할것: deps에 데이터·themeTick 포함(테마 전환 시 축색 갱신), 언마운트 시 destroy
 * ⛔말것: 여기서 데이터 fetch·집계 금지(표시만)
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";

Chart.register(...registerables);

/** CSS 변수 읽기(축·그리드 색). */
export const cvar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";

/** data-theme 변경 시 카운터 증가 → 차트 재렌더 트리거. */
export function useThemeTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const obs = new MutationObserver(() => setTick((t) => t + 1));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return tick;
}

export default function Chartjs({
  config,
  height,
  deps,
}: {
  config: () => ChartConfiguration;
  height: number;
  deps: unknown[];
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const chart = useRef<Chart | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    chart.current = new Chart(ref.current, config());
    return () => chart.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}
