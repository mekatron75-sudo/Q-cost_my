/**
 * components/analytics/DeptScreen.tsx  — 화면 dept(부서별 분석, READ 전용)
 * 역할: /api/analytics/dept(mode month|cum) → 부서×분류 표 + 스택막대 + Export
 * 연결: /api/analytics/dept(+export) / components/charts/Chartjs / lib/ui/cat
 * ✅할것: 데이터는 서버 계산 API만, mode·월 선택, Export 서버 xlsx
 * ⛔말것: 계산 재구현 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import MonthPicker from "@/components/common/MonthPicker";
import Chartjs, { cvar, useThemeTick } from "@/components/charts/Chartjs";
import { CATS, CAT_LABEL, CAT_COLOR } from "@/lib/ui/cat";

interface Row { dept: string; A: number; P: number; IF: number; EF: number; total: number }
const fmt = (n: number) => (n ? n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : "0");

export default function DeptScreen({ plantId }: { plantId: string }) {
  const [yearMonth, setYearMonth] = useState("2026-06");
  const [mode, setMode] = useState<"month" | "cum">("cum");
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const tick = useThemeTick();

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch(`/api/analytics/dept?plantId=${plantId}&yearMonth=${yearMonth}&mode=${mode}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows(j.data.rows);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, yearMonth, mode]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <ActionBar title="부서별 분석" sub="분석 › dept · VIEWER" help="dept">
        <MonthPicker value={yearMonth} onChange={setYearMonth} />
        <select className="pick" value={mode} onChange={(e) => setMode(e.target.value as "month" | "cum")}>
          <option value="cum">누적(~기준월)</option>
          <option value="month">금월</option>
        </select>
        <a className="btn export" href={`/api/analytics/dept/export?plantId=${plantId}&yearMonth=${yearMonth}&mode=${mode}`}>⬇ Export</a>
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {err && <div className="banner">⚠ {err}</div>}
        <div className="card" style={{ padding: "13px 15px 9px", marginBottom: 12 }}>
          <div className="ch-t">부서 × 분류 비용 ({mode === "cum" ? "누적" : "금월"})</div>
          <div className="ch-s">부서별 비용 구조(스택)</div>
          <Chartjs height={280} deps={[rows, tick]} config={() => {
            const ax = { ticks: { color: cvar("--dim") }, grid: { color: cvar("--border") } };
            return {
              type: "bar",
              data: { labels: rows.map((r) => r.dept), datasets: CATS.map((c) => ({ label: CAT_LABEL[c], data: rows.map((r) => r[c]), backgroundColor: CAT_COLOR[c], stack: "s", borderRadius: 2 })) },
              options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: cvar("--dim"), font: { size: 11 } } } }, scales: { x: { stacked: true, ...ax }, y: { stacked: true, ...ax } } },
            };
          }} />
        </div>
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "auto" }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
            <thead><tr>{["부서", ...CATS.map((c) => CAT_LABEL[c]), "합계"].map((h, i) => <th key={i} style={{ ...th, textAlign: i === 0 ? "left" : "right" }}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.dept}>
                  <td style={td}>{r.dept}</td>
                  {CATS.map((c) => <td key={c} style={{ ...td, ...num }}>{fmt(r[c])}</td>)}
                  <td style={{ ...td, ...num, fontWeight: 700 }}>{fmt(r.total)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 800, background: "var(--surface2)" }}>
                <td style={td}>합계</td>
                {CATS.map((c) => <td key={c} style={{ ...td, ...num }}>{fmt(rows.reduce((a, r) => a + r[c], 0))}</td>)}
                <td style={{ ...td, ...num }}>{fmt(rows.reduce((a, r) => a + r.total, 0))}</td>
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
