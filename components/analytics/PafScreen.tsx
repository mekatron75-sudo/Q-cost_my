/**
 * components/analytics/PafScreen.tsx  — 화면 paf(PAF 구조 분석, READ 전용)
 * 역할: /api/analytics/paf → 적합(A+P) vs 실패(IF+EF) 요약카드 + 월별 스택 + 도넛 + Export
 * 연결: /api/analytics/paf(+export) / components/charts/Chartjs
 * ✅할것: 데이터는 서버 계산 API만, 연도 선택, Export 서버 xlsx
 * ⛔말것: 계산 재구현 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import Chartjs, { cvar, useThemeTick } from "@/components/charts/Chartjs";

interface PafMonth { yearMonth: string; conformance: number; failure: number; total: number }
interface Paf { monthly: PafMonth[]; summary: { conformance: number; failure: number; total: number; conformanceRatio: number; failureRatio: number } }
const fmt = (n: number) => (n ? n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : "0");
const CONF = "#2DD4A7", FAIL = "#FF5A5F";

export default function PafScreen({ plantId }: { plantId: string }) {
  const [year, setYear] = useState(2026);
  const [paf, setPaf] = useState<Paf | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tick = useThemeTick();

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch(`/api/analytics/paf?plantId=${plantId}&year=${year}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setPaf({ monthly: j.data.monthly, summary: j.data.summary });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, year]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <ActionBar title="PAF 구조 분석" sub="분석 › paf · VIEWER" help="paf">
        <select className="pick" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <a className="btn export" href={`/api/analytics/paf/export?plantId=${plantId}&year=${year}`}>⬇ Export</a>
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {err && <div className="banner">⚠ {err}</div>}
        {paf && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginBottom: 12 }}>
              <div className="card kpi g" style={{ borderLeft: `3px solid ${CONF}`, padding: "11px 13px" }}>
                <div className="dim" style={{ fontSize: 11, fontWeight: 700 }}>적합비용 (예방+평가)</div>
                <div style={{ fontSize: 23, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{fmt(paf.summary.conformance)}<span className="dim" style={{ fontSize: 11 }}> 천원</span></div>
                <div style={{ fontSize: 10.5, color: "var(--faint)" }}>{paf.summary.conformanceRatio.toFixed(1)}%</div>
              </div>
              <div className="card" style={{ borderLeft: `3px solid ${FAIL}`, padding: "11px 13px" }}>
                <div className="dim" style={{ fontSize: 11, fontWeight: 700 }}>실패비용 (내부+외부)</div>
                <div style={{ fontSize: 23, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{fmt(paf.summary.failure)}<span className="dim" style={{ fontSize: 11 }}> 천원</span></div>
                <div style={{ fontSize: 10.5, color: "var(--faint)" }}>{paf.summary.failureRatio.toFixed(1)}%</div>
              </div>
              <div className="card" style={{ padding: "11px 13px" }}>
                <div className="dim" style={{ fontSize: 11, fontWeight: 700 }}>총 Q-cost</div>
                <div style={{ fontSize: 23, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{fmt(paf.summary.total)}<span className="dim" style={{ fontSize: 11 }}> 천원</span></div>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }} className="grid-charts">
              <div className="card" style={{ padding: "13px 15px 9px" }}>
                <div className="ch-t">월별 적합 vs 실패 (스택)</div><div className="ch-s">예방·평가(녹) vs 내부·외부실패(적)</div>
                <Chartjs height={250} deps={[paf, tick]} config={() => {
                  const ax = { ticks: { color: cvar("--dim") }, grid: { color: cvar("--border") } };
                  return { type: "bar", data: { labels: paf.monthly.map((m) => m.yearMonth.slice(5)), datasets: [{ label: "적합", data: paf.monthly.map((m) => m.conformance), backgroundColor: CONF, stack: "s", borderRadius: 2 }, { label: "실패", data: paf.monthly.map((m) => m.failure), backgroundColor: FAIL, stack: "s", borderRadius: 2 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: cvar("--dim"), font: { size: 11 } } } }, scales: { x: { stacked: true, ...ax }, y: { stacked: true, ...ax } } } };
                }} />
              </div>
              <div className="card" style={{ padding: "13px 15px 9px" }}>
                <div className="ch-t">구조 비중</div><div className="ch-s">적합 vs 실패</div>
                <Chartjs height={250} deps={[paf, tick]} config={() => ({
                  type: "doughnut",
                  data: { labels: ["적합(A+P)", "실패(IF+EF)"], datasets: [{ data: [paf.summary.conformance, paf.summary.failure], backgroundColor: [CONF, FAIL], borderColor: cvar("--surface"), borderWidth: 2 }] },
                  options: { responsive: true, maintainAspectRatio: false, cutout: "60%", plugins: { legend: { position: "bottom", labels: { color: cvar("--dim"), font: { size: 11 }, boxWidth: 10 } } } },
                })} />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
