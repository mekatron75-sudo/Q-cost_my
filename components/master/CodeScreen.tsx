/**
 * components/master/CodeScreen.tsx  — 화면 code(Q-cost 체계) CRUD 그리드 + Import
 * 역할: 표준 34+커스텀 코드 조회·Export(전 역할)/신규·수정·삭제·Import(ADMIN). 검색·분류배지·활성상태·입력검증
 * 연결: /api/codes(GET·POST)·/api/codes/[id](PATCH·DELETE)·/api/codes/import·/api/codes/export / lib/session(Role) / DB구성 QcostCode
 * ✅할것: ADMIN만 쓰기 UI 노출, Export는 전 역할 노출(기밀 아님), 저장=신규 POST+수정 PATCH 일괄→재조회
 * ⛔말것: 신규 API 생성 금지, code 값 수정 전송 금지(생성 시만), orgId·계산값 관여 금지
 * 최근변경: 2026-07-16 Phase 12a — Export 버튼(전 역할) 추가
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";
import type { Category } from "@/lib/calc/formulas";

type Cycle = "MONTHLY" | "HALF" | "CASE";
const CYCLES: { key: Cycle; label: string }[] = [
  { key: "MONTHLY", label: "월" }, { key: "HALF", label: "반기" }, { key: "CASE", label: "건" },
];
const CATS: Category[] = ["A", "P", "IF", "EF"];

interface ServerCode {
  id: string; category: Category; code: string; name: string;
  definition: string | null; formula: string | null; cycle: Cycle; ownerDept: string | null; active: boolean;
}
interface EditRow {
  key: string; id?: string; _new?: boolean; _dirty?: boolean;
  category: Category; code: string; name: string;
  definition: string; formula: string; cycle: Cycle; ownerDept: string; active: boolean;
}

let keySeq = 0;
const newKey = () => `c${++keySeq}`;
const nz = (v: string | null): string => v ?? "";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

function toEdit(c: ServerCode): EditRow {
  return {
    key: newKey(), id: c.id, category: c.category, code: c.code, name: c.name,
    definition: nz(c.definition), formula: nz(c.formula), cycle: c.cycle, ownerDept: nz(c.ownerDept), active: c.active,
  };
}

export default function CodeScreen({ role }: { role: Role }) {
  const canWrite = role === "ADMIN";
  const [rows, setRows] = useState<EditRow[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ codes: ServerCode[]; count: number }>("/api/codes");
      setRows(d.codes.map(toEdit));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) =>
      r.code.toLowerCase().includes(t) || r.name.toLowerCase().includes(t) ||
      r.definition.toLowerCase().includes(t) || r.ownerDept.toLowerCase().includes(t));
  }, [rows, q]);

  function patch(key: string, field: keyof EditRow, value: string | boolean) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }

  function addRow() {
    setRows((rs) => [
      { key: newKey(), _new: true, category: "A", code: "", name: "", definition: "", formula: "", cycle: "MONTHLY", ownerDept: "", active: true },
      ...rs,
    ]);
  }

  async function removeRow(row: EditRow) {
    if (row._new) { setRows((rs) => rs.filter((r) => r.key !== row.key)); return; }
    if (!confirm(`코드 ${row.code}(${row.name})를 삭제할까요?`)) return;
    setErr(null); setMsg(null);
    try {
      const r = await fetch(`/api/codes/${row.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows((rs) => rs.filter((r2) => r2.key !== row.key));
      setMsg(`코드 ${row.code} 삭제됨`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    const news = rows.filter((r) => r._new);
    const edits = rows.filter((r) => !r._new && r._dirty && r.id);
    const invalid = [...news, ...edits].find((r) => !r.name.trim());
    if (invalid) { setErr("항목명은 필수입니다"); setBusy(false); return; }
    const badNew = news.find((r) => !r.code.trim());
    if (badNew) { setErr("신규 코드의 '코드' 값은 필수입니다"); setBusy(false); return; }
    try {
      for (const r of news) {
        const res = await fetch("/api/codes", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: r.category, code: r.code.trim(), name: r.name.trim(),
            definition: r.definition.trim() || null, formula: r.formula.trim() || null,
            cycle: r.cycle, ownerDept: r.ownerDept.trim() || null,
          }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`신규 저장 실패(${r.code}): ${j.error?.message}`);
      }
      for (const r of edits) {
        const res = await fetch(`/api/codes/${r.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: r.category, name: r.name.trim(),
            definition: r.definition.trim() || null, formula: r.formula.trim() || null,
            cycle: r.cycle, ownerDept: r.ownerDept.trim() || null, active: r.active,
          }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`수정 저장 실패(${r.code}): ${j.error?.message}`);
      }
      setMsg(`저장 완료 — 신규 ${news.length} · 수정 ${edits.length}`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function onImportFile(f: File) {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/codes/import", { method: "POST", body: fd });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`Import 완료 — ${j.data.upserted}건 반영(체계 시트)`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const dirtyCount = rows.filter((r) => r._new || r._dirty).length;

  return (
    <>
      <ActionBar title="Q-cost 체계" sub={`마스터 › code · ${canWrite ? "쓰기 ADMIN" : "조회 " + role}`} help="code">
        <a className="btn export" href="/api/codes/export">⬇ Export</a>
        {canWrite && <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>⬆ Import</button>}
        {canWrite && <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}</button>}
      </ActionBar>
      <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f); }} />

      <div style={{ padding: "12px 14px" }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          {canWrite && <button className="btn" onClick={addRow} disabled={busy}>＋ 코드 추가</button>}
          <input className="pick" style={{ width: 240 }} placeholder="🔎 코드·항목·정의·담당 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>
            {filtered.length}/{rows.length}개 코드{!canWrite && " · 읽기 전용"}
          </span>
        </div>

        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap", width: "100%" }}>
            <thead>
              <tr>
                {[canWrite ? "" : null, "분류", "코드", "항목명", "정의", "산출식", "주기", "담당", "활성"].filter((h) => h !== null).map((h, i) => (
                  <th key={i} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={canWrite ? 9 : 8} className="dim" style={{ padding: 16, textAlign: "center" }}>표시할 코드가 없습니다.</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : r.active ? undefined : { opacity: 0.55 }}>
                  {canWrite && <td style={td}><button className="btn" style={miniBtn} onClick={() => removeRow(r)} title="삭제">✕</button></td>}
                  <td style={td}>
                    {canWrite ? (
                      <select style={inp(64)} value={r.category} onChange={(e) => patch(r.key, "category", e.target.value)}>
                        {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    ) : <span className={`badge b-${r.category.toLowerCase()}`}>{r.category}</span>}
                  </td>
                  <td style={td}>
                    {canWrite && r._new
                      ? <input style={inp(80)} value={r.code} onChange={(e) => patch(r.key, "code", e.target.value)} placeholder="예: A12" />
                      : <b>{r.code}</b>}
                  </td>
                  <td style={td}>{canWrite ? <input style={inp(180)} value={r.name} onChange={(e) => patch(r.key, "name", e.target.value)} /> : r.name}</td>
                  <td style={{ ...td, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", color: "var(--dim)" }}>
                    {canWrite ? <input style={inp(220)} value={r.definition} onChange={(e) => patch(r.key, "definition", e.target.value)} /> : (r.definition || "-")}
                  </td>
                  <td style={{ ...td, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", color: "var(--dim)" }}>
                    {canWrite ? <input style={inp(160)} value={r.formula} onChange={(e) => patch(r.key, "formula", e.target.value)} /> : (r.formula || "-")}
                  </td>
                  <td style={td}>
                    {canWrite ? (
                      <select style={inp(70)} value={r.cycle} onChange={(e) => patch(r.key, "cycle", e.target.value)}>
                        {CYCLES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                    ) : CYCLES.find((c) => c.key === r.cycle)?.label}
                  </td>
                  <td style={td}>{canWrite ? <input style={inp(96)} value={r.ownerDept} onChange={(e) => patch(r.key, "ownerDept", e.target.value)} /> : (r.ownerDept || "-")}</td>
                  <td style={{ ...td, textAlign: "center" }}>
                    {canWrite && !r._new
                      ? <input type="checkbox" checked={r.active} onChange={(e) => patch(r.key, "active", e.target.checked)} />
                      : <span className={`badge ${r.active ? "b-ok" : "b-dg"}`}>{r.active ? "활성" : "비활성"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="note">
          ※ 표준 34코드(A1~11·P1~9·IF1~8·EF1~6). 코드 값은 생성 시에만 지정하며 이후 변경 불가(원장 참조 무결성). 사용 중 코드는 삭제 대신 비활성을 사용하세요.
        </div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
const inp = (w: number): React.CSSProperties => ({ width: w, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12, padding: "3px 6px" });
const miniBtn: React.CSSProperties = { height: 22, padding: "0 7px", fontSize: 11 };
const rowNew: React.CSSProperties = { background: "color-mix(in srgb, var(--ok) 8%, transparent)" };
const rowDirty: React.CSSProperties = { background: "color-mix(in srgb, var(--amber) 10%, transparent)" };
