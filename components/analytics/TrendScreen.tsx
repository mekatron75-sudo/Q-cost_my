/**
 * components/analytics/TrendScreen.tsx  — 화면 trend(월별 추이, READ 전용)
 * 역할: /api/trend 조회 → 월×분류 표 + 콤보차트(분류 스택막대 + 실패비중 선) + Export
 * 연결: /api/trend·/api/trend/export / components/charts/Chartjs / lib/ui/cat
 * ✅할것: 데이터는 서버 계산 API만, 연도 선택, Export는 서버 xlsx 다운로드
 * ⛔말것: 계산 재구현 금지(표는 서버 rows 그대로)
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import Chartjs, { cvar, useThemeTick } from "@/components/charts/Chartjs";
import { CATS, CAT_LABEL, CAT_COLOR } from "@/lib/ui/cat";

interface Row { yearMonth: string; A: number; P: number; IF: number; EF: number; total: number }
const fmt = (n: number) => (n ? n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : "0");

export default function TrendScreen({ plantId }: { plantId: string }) {
  const [year, setYear] = useState(2026);
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const tick = useThemeTick();

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch(`/api/trend?plantId=${plantId}&year=${year}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows(j.data.rows);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, year]);
  useEffect(() => { load(); }, [load]);

  const yearTotal = rows.reduce((a, r) => a + r.total, 0);

  return (
    <>
      <ActionBar title="월별 추이" sub="분석 › trend · VIEWER" help="trend">
        <select className="pick" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <a className="btn export" href={`/api/trend/export?plantId=${plantId}&year=${year}`}>⬇ Export</a>
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {err && <div className="banner">⚠ {err}</div>}
        <div className="card" style={{ padding: "13px 15px 9px", marginBottom: 12 }}>
          <div className="ch-t">월별 Q-cost 추이 · 실패비용 비중</div>
          <div className="ch-s">막대=분류별 월간 비용(좌축) · 선=실패비용 비중 %(우축)</div>
          <Chartjs height={280} deps={[rows, tick]} config={() => {
            const ax = { ticks: { color: cvar("--dim") }, grid: { color: cvar("--border") } };
            return {
              type: "bar",
              data: {
                labels: rows.map((r) => r.yearMonth.slice(5)),
                datasets: [
                  ...CATS.map((c) => ({ label: CAT_LABEL[c], data: rows.map((r) => r[c]), backgroundColor: CAT_COLOR[c], stack: "s", yAxisID: "y", borderRadius: 2 })),
                  { type: "line" as const, label: "실패비중 %", data: rows.map((r) => (r.total ? ((r.IF + r.EF) / r.total) * 100 : 0)), borderColor: cvar("--danger"), backgroundColor: cvar("--danger"), yAxisID: "y1", tension: 0.3, pointRadius: 2 },
                ],
              },
              options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { color: cvar("--dim"), font: { size: 11 } } } },
                scales: { x: { stacked: true, ...ax }, y: { stacked: true, ...ax }, y1: { position: "right", ticks: { color: cvar("--danger"), callback: (v) => `${v}%` }, grid: { drawOnChartArea: false } } },
              },
            };
          }} />
        </div>
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "auto" }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
            <thead><tr>{["월", ...CATS.map((c) => CAT_LABEL[c]), "합계"].map((h, i) => <th key={i} style={{ ...th, textAlign: i === 0 ? "left" : "right" }}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.yearMonth}>
                  <td style={td}>{r.yearMonth}</td>
                  {CATS.map((c) => <td key={c} style={{ ...td, ...num }}>{fmt(r[c])}</td>)}
                  <td style={{ ...td, ...num, fontWeight: 700 }}>{fmt(r.total)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 800, background: "var(--surface2)" }}>
                <td style={td}>연간</td>
                {CATS.map((c) => <td key={c} style={{ ...td, ...num }}>{fmt(rows.reduce((a, r) => a + r[c], 0))}</td>)}
                <td style={{ ...td, ...num }}>{fmt(yearTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums" };
