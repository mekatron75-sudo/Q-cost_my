/**
 * components/target/TargetScreen.tsx  — 화면 target(연간 목표)
 * 역할: 목표 누적매출·분류별 목표비율(%) 입력/저장(PUT). 환산 목표금액·비율합은 계산열(표시). 비율합≠1% 경고
 * 연결: /api/targets(GET·PUT) / lib/calc/formulas(targetAmounts) / DB구성 AnnualTarget
 * ✅할것: 비율은 %로 입력(저장 시 ÷100), 환산금액=목표매출×비율 표시, 저장 후 재조회, ADMIN 쓰기
 * ⛔말것: 목표금액(계산값) 저장 금지, 비율합 강제 거부 금지(경고만)
 * 최근변경: 2026-07-15 Phase 8b 최초 작성
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import { type Category } from "@/lib/calc/formulas";

const CATS: { key: Category; label: string }[] = [
  { key: "A", label: "평가비용(A)" }, { key: "P", label: "예방비용(P)" },
  { key: "IF", label: "내부실패(IF)" }, { key: "EF", label: "외부실패(EF)" },
];

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}
const fmt = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 2 });

export default function TargetScreen({ plantId }: { plantId: string }) {
  const [year, setYear] = useState(2026);
  const [targetSales, setTargetSales] = useState("0");
  const [pct, setPct] = useState<Record<Category, string>>({ A: "0", P: "0", IF: "0", EF: "0" });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ exists: boolean; target: { targetSales: number; ratios: Record<string, number> } | null }>(`/api/targets?plantId=${plantId}&year=${year}`);
      if (d.exists && d.target) {
        setTargetSales(String(d.target.targetSales));
        setPct({
          A: String(d.target.ratios.ratioA * 100), P: String(d.target.ratios.ratioP * 100),
          IF: String(d.target.ratios.ratioIF * 100), EF: String(d.target.ratios.ratioEF * 100),
        });
      } else { setTargetSales("0"); setPct({ A: "0", P: "0", IF: "0", EF: "0" }); }
      setDirty(false);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, year]);
  useEffect(() => { load(); }, [load]);

  const sales = Number(targetSales) || 0;
  const pctNum = (c: Category) => (pct[c].trim() === "" ? 0 : Number(pct[c]));
  const totalPct = useMemo(() => CATS.reduce((a, c) => a + pctNum(c.key), 0), [pct]);
  const warning = Math.abs(totalPct - 1) > 1e-9;

  function setP(c: Category, v: string) { setPct((p) => ({ ...p, [c]: v })); setDirty(true); }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/targets", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plantId, year, targetSales: sales, ratioA: pctNum("A") / 100, ratioP: pctNum("P") / 100, ratioIF: pctNum("IF") / 100, ratioEF: pctNum("EF") / 100 }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(j.data.target.ratioWarning ? "저장됨(비율합이 1%가 아닙니다 — 확인 필요)" : "저장 완료"); await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <ActionBar title="연간 목표" sub="마스터 › target · ADMIN" help="target">
        <select className="pick" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <button className="btn primary" onClick={save} disabled={busy || !dirty}>💾 저장</button>
      </ActionBar>

      <div style={{ padding: "12px 14px", maxWidth: 680 }}>
        {(msg || err) && <div className={err ? "banner" : "note"} style={{ marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>{err ? `⚠ ${err}` : `✓ ${msg}`}</div>}

        <div className="card" style={{ padding: "12px 14px", marginBottom: 12, display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ fontSize: 12.5, fontWeight: 700 }}>목표 누적매출액(천원)</label>
          <input style={{ ...inpN, width: 200 }} value={targetSales} onChange={(e) => { setTargetSales(e.target.value); setDirty(true); }} />
        </div>

        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
            <thead>
              <tr>
                <th style={th}>분류</th><th style={{ ...th, textAlign: "right" }}>목표 비율(%) — 입력</th><th style={{ ...th, textAlign: "right" }}>환산 목표금액(천원) — 계산</th>
              </tr>
            </thead>
            <tbody>
              {CATS.map((c) => (
                <tr key={c.key}>
                  <td style={td}><span className={`badge b-${c.key.toLowerCase()}`}>{c.label}</span></td>
                  <td style={{ ...td, textAlign: "right" }}><input style={inpN} value={pct[c.key]} onChange={(e) => setP(c.key, e.target.value)} /></td>
                  <td style={{ ...td, ...calc }}>{fmt(sales * (pctNum(c.key) / 100))}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 800, background: "var(--surface2)" }}>
                <td style={td}>합계</td>
                <td style={{ ...td, textAlign: "right", color: warning ? "var(--danger)" : "var(--ok)" }}>{totalPct.toFixed(3)}% {warning ? "⚠" : "✓"}</td>
                <td style={{ ...td, textAlign: "right" }}>{fmt(sales * (totalPct / 100))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="note">※ 비율은 %로 입력(예: 예방 0.45). 합이 1%가 아니면 경고하지만 저장은 허용됩니다. 환산금액=목표매출×비율.</div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "4px 8px", border: "1px solid var(--border)" };
const calc: React.CSSProperties = { textAlign: "right", color: "var(--dim)", background: "var(--surface2)", fontVariantNumeric: "tabular-nums" };
const inpN: React.CSSProperties = { width: 120, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12.5, padding: "3px 6px", textAlign: "right" };
