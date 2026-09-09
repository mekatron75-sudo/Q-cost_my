/**
 * components/analytics/PafStructureScreen.tsx  — 화면 paf-structure(고장구조 분석, READ 전용)
 * 역할: /api/analytics/paf-structure → 문제×영역×고장 조합별 누적 Q-cost 순위표(순위/문제/영역/고장/Q-cost/비중/Trend)
 * 연결: /api/analytics/paf-structure / components/common/MonthPicker
 * ✅할것: 데이터는 서버 계산 API만, 연·월 선택
 * ⛔말것: 계산 재구현 금지. 기존 paf(비용분류 A/P/IF/EF) 화면과 혼동 금지 — 이 화면은 문제/영역/고장 구조분류 전용
 * 최근변경: 2026-08-24 대시보드 확장 Phase B 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import MonthPicker from "@/components/common/MonthPicker";

interface PafStructureRow {
  problem: string; area: string; failure: string;
  amount: number; ratio: number; trendDelta: number | null;
}

const fmt = (n: number) => (n ? n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : "0");

function trendBadge(delta: number | null) {
  if (delta === null) return <span className="dim">-</span>;
  if (delta > 0) return <span style={{ color: "var(--danger)" }}>▲ {fmt(delta)}</span>;
  if (delta < 0) return <span style={{ color: "var(--ok)" }}>▼ {fmt(Math.abs(delta))}</span>;
  return <span className="dim">- 0</span>;
}

export default function PafStructureScreen({ plantId }: { plantId: string }) {
  const [yearMonth, setYearMonth] = useState("2026-06");
  const [rows, setRows] = useState<PafStructureRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch(`/api/analytics/paf-structure?plantId=${plantId}&yearMonth=${yearMonth}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows(j.data.rows);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, yearMonth]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <ActionBar title="고장구조 분석(PAF)" sub="분석 › paf-structure · VIEWER" help="paf-structure">
        <MonthPicker value={yearMonth} onChange={setYearMonth} />
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {err && <div className="banner">⚠ {err}</div>}
        <div className="note" style={{ marginTop: 0 }}>
          ※ 문제(Problem)·영역(Area)·고장(Failure) 구조분류 기준 누적(1월~{yearMonth.slice(5)}월) Q-cost 순위입니다. 품질비용 입력에서 미지정 항목은 &quot;미분류&quot;로 묶입니다.
        </div>
        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8, marginTop: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap", width: "100%" }}>
            <thead>
              <tr>
                {["순위", "P 문제", "A 영역", "F 고장", "Q-cost(천원)", "비중", "Trend(전월대비)"].map((h, i) => (
                  <th key={i} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!rows || rows.length === 0 ? (
                <tr><td colSpan={7} className="dim" style={{ padding: 16, textAlign: "center" }}>{rows ? "표시할 데이터가 없습니다." : "불러오는 중…"}</td></tr>
              ) : rows.map((r, i) => (
                <tr key={i}>
                  <td style={td}>{i + 1}</td>
                  <td style={td}>{r.problem}</td>
                  <td style={td}>{r.area}</td>
                  <td style={td}>{r.failure}</td>
                  <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmt(r.amount)}</td>
                  <td style={{ ...td, textAlign: "right" }}>{r.ratio.toFixed(1)}%</td>
                  <td style={{ ...td, textAlign: "right" }}>{trendBadge(r.trendDelta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
