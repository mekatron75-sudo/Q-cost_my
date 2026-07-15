/**
 * components/sales/SalesScreen.tsx  — 화면 sales(매출 입력)
 * 역할: 연 12개월 매출액 입력/저장(PUT) + Import(매출_입력 시트) + Export. 누적·전월대비는 계산열(표시)
 * 연결: /api/sales(GET·PUT)·/import·/export / lib/serialize/sales(buildSalesYear 표시 계산)
 * ✅할것: 저장=PUT 후 재조회(새로고침 유지), 누적·전월대비 저장 금지(GET 계산), MANAGER 쓰기
 * ⛔말것: 계산값 저장 금지, localStorage·목업 금지
 * 최근변경: 2026-07-15 Phase 8b 최초 작성
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import { buildSalesYear } from "@/lib/serialize/sales";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}
const fmt = (n: number | null) => (n === null ? "-" : n.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));

export default function SalesScreen({ plantId }: { plantId: string }) {
  const [year, setYear] = useState(2026);
  const [amounts, setAmounts] = useState<string[]>(Array(12).fill(""));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ months: { month: number; amount: number }[] }>(`/api/sales?plantId=${plantId}&year=${year}`);
      const arr = Array(12).fill("");
      for (const m of d.months) arr[m.month - 1] = m.amount ? String(m.amount) : "";
      setAmounts(arr);
      setDirty(false);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, year]);
  useEffect(() => { load(); }, [load]);

  const computed = useMemo(
    () => buildSalesYear(amounts.map((a, i) => ({ month: i + 1, amount: a.trim() === "" ? 0 : Number(a) }))),
    [amounts],
  );

  function setAmount(i: number, v: string) {
    setAmounts((a) => { const n = [...a]; n[i] = v; return n; });
    setDirty(true);
  }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const months = amounts.map((a, i) => ({ month: i + 1, amount: a.trim() === "" ? 0 : Number(a) }));
      const r = await fetch("/api/sales", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plantId, year, months }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg("저장 완료"); await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function doImport(f: File) {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const fd = new FormData(); fd.append("file", f); fd.append("plantId", plantId); fd.append("year", String(year));
      const r = await fetch("/api/sales/import", { method: "POST", body: fd });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`Import 완료 — ${j.data.upserted}개월`); await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <ActionBar title="매출 입력" sub="입력 › sales · MANAGER" help="sales">
        <select className="pick" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <button className="btn" onClick={() => fileRef.current?.click()}>⬆ Import</button>
        <a className="btn export" href={`/api/sales/export?plantId=${plantId}&year=${year}`}>⬇ Export</a>
        <button className="btn primary" onClick={save} disabled={busy || !dirty}>💾 저장</button>
        <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); }} />
      </ActionBar>

      <div style={{ padding: "12px 14px", maxWidth: 720 }}>
        {(msg || err) && <div className={err ? "banner" : "note"} style={{ marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>{err ? `⚠ ${err}` : `✓ ${msg}`}</div>}
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
            <thead>
              <tr>
                <th style={th}>월</th><th style={{ ...th, textAlign: "right" }}>매출액(천원) — 입력</th>
                <th style={{ ...th, textAlign: "right" }}>누적매출액(천원) — 계산</th><th style={{ ...th, textAlign: "right" }}>전월대비(%) — 계산</th>
              </tr>
            </thead>
            <tbody>
              {computed.map((m, i) => (
                <tr key={m.month}>
                  <td style={td}>{m.month}월</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    <input style={inpN} value={amounts[i]} onChange={(e) => setAmount(i, e.target.value)} placeholder="0" />
                  </td>
                  <td style={{ ...td, ...calc }}>{fmt(m.cumulative)}</td>
                  <td style={{ ...td, ...calc, color: m.momPercent !== null && m.momPercent < 0 ? "var(--danger)" : "var(--dim)" }}>
                    {m.momPercent === null ? "-" : `${m.momPercent.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
              <tr style={{ fontWeight: 800, background: "var(--surface2)" }}>
                <td style={td}>연간</td>
                <td style={{ ...td, textAlign: "right" }}>{fmt(computed.reduce((a, m) => a + m.amount, 0))}</td>
                <td style={{ ...td, textAlign: "right" }}>{fmt(computed[11].cumulative)}</td>
                <td style={td}></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="note">※ 누적매출액·전월대비(%)는 계산열 — 입력 시 즉시 재계산, DB에는 매출액만 저장.</div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
const calc: React.CSSProperties = { textAlign: "right", color: "var(--dim)", background: "var(--surface2)", fontVariantNumeric: "tabular-nums" };
const inpN: React.CSSProperties = { width: 160, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12.5, padding: "3px 6px", textAlign: "right" };
