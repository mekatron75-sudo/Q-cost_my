/**
 * components/master/PartnerScreen.tsx  — 화면 partner(협력사·고객사 마스터) CRUD 그리드
 * 역할: 협력사·고객사 조회(전 역할)/신규·수정·삭제(ADMIN). 검색·구분(SUPPLIER/CUSTOMER)·활성상태
 * 연결: /api/partners(GET·POST)·/api/partners/[id](PATCH·DELETE) / lib/session(Role)
 * ✅할것: ADMIN만 쓰기 UI 노출, 저장=신규 POST+수정 PATCH 일괄→재조회
 * ⛔말것: 신규 API 생성 금지, code 값 수정 전송 금지(생성 시만), orgId 관여 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";

type PartnerType = "SUPPLIER" | "CUSTOMER";
const TYPES: { key: PartnerType; label: string }[] = [
  { key: "SUPPLIER", label: "협력사" }, { key: "CUSTOMER", label: "고객사" },
];

interface ServerPartner {
  id: string; code: string; name: string; type: PartnerType;
  bizNo: string | null; contact: string | null; active: boolean;
}
interface EditRow {
  key: string; id?: string; _new?: boolean; _dirty?: boolean;
  code: string; name: string; type: PartnerType; bizNo: string; contact: string; active: boolean;
}

let keySeq = 0;
const newKey = () => `pt${++keySeq}`;
const nz = (v: string | null): string => v ?? "";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

function toEdit(p: ServerPartner): EditRow {
  return { key: newKey(), id: p.id, code: p.code, name: p.name, type: p.type, bizNo: nz(p.bizNo), contact: nz(p.contact), active: p.active };
}

export default function PartnerScreen({ role }: { role: Role }) {
  const canWrite = role === "ADMIN";
  const [rows, setRows] = useState<EditRow[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ partners: ServerPartner[]; count: number }>("/api/partners");
      setRows(d.partners.map(toEdit));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) =>
      r.code.toLowerCase().includes(t) || r.name.toLowerCase().includes(t) ||
      r.bizNo.toLowerCase().includes(t) || r.contact.toLowerCase().includes(t));
  }, [rows, q]);

  function patch(key: string, field: keyof EditRow, value: string | boolean) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }

  function addRow() {
    setRows((rs) => [{ key: newKey(), _new: true, code: "", name: "", type: "SUPPLIER", bizNo: "", contact: "", active: true }, ...rs]);
  }

  async function removeRow(row: EditRow) {
    if (row._new) { setRows((rs) => rs.filter((r) => r.key !== row.key)); return; }
    if (!confirm(`협력사 ${row.code}(${row.name})를 삭제할까요?`)) return;
    setErr(null); setMsg(null);
    try {
      const r = await fetch(`/api/partners/${row.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows((rs) => rs.filter((r2) => r2.key !== row.key));
      setMsg(`협력사 ${row.code} 삭제됨`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    const news = rows.filter((r) => r._new);
    const edits = rows.filter((r) => !r._new && r._dirty && r.id);
    const invalid = [...news, ...edits].find((r) => !r.name.trim());
    if (invalid) { setErr("협력사명은 필수입니다"); setBusy(false); return; }
    const badNew = news.find((r) => !r.code.trim());
    if (badNew) { setErr("신규 협력사의 '코드' 값은 필수입니다"); setBusy(false); return; }
    try {
      for (const r of news) {
        const res = await fetch("/api/partners", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: r.code.trim(), name: r.name.trim(), type: r.type,
            bizNo: r.bizNo.trim() || null, contact: r.contact.trim() || null,
          }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`신규 저장 실패(${r.code}): ${j.error?.message}`);
      }
      for (const r of edits) {
        const res = await fetch(`/api/partners/${r.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: r.name.trim(), type: r.type,
            bizNo: r.bizNo.trim() || null, contact: r.contact.trim() || null, active: r.active,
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

  const dirtyCount = rows.filter((r) => r._new || r._dirty).length;

  return (
    <>
      <ActionBar title="협력사·고객사 마스터" sub={`마스터 › partner · ${canWrite ? "쓰기 ADMIN" : "조회 " + role}`} help="partner">
        {canWrite && <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}</button>}
      </ActionBar>

      <div style={{ padding: "12px 14px" }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          {canWrite && <button className="btn" onClick={addRow} disabled={busy}>＋ 협력사 추가</button>}
          <input className="pick" style={{ width: 240 }} placeholder="🔎 코드·회사명·사업자번호·담당자 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>
            {filtered.length}/{rows.length}개{!canWrite && " · 읽기 전용"}
          </span>
        </div>

        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap", width: "100%" }}>
            <thead>
              <tr>
                {[canWrite ? "" : null, "구분", "코드", "회사명", "사업자번호", "담당자", "활성"].filter((h) => h !== null).map((h, i) => (
                  <th key={i} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={canWrite ? 7 : 6} className="dim" style={{ padding: 16, textAlign: "center" }}>표시할 항목이 없습니다.</td></tr>
              ) : filtered.map((r) => (
                <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : r.active ? undefined : { opacity: 0.55 }}>
                  {canWrite && <td style={td}><button className="btn" style={miniBtn} onClick={() => removeRow(r)} title="삭제">✕</button></td>}
                  <td style={td}>
                    {canWrite ? (
                      <select style={inp(80)} value={r.type} onChange={(e) => patch(r.key, "type", e.target.value)}>
                        {TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                    ) : TYPES.find((t) => t.key === r.type)?.label}
                  </td>
                  <td style={td}>
                    {canWrite && r._new
                      ? <input style={inp(90)} value={r.code} onChange={(e) => patch(r.key, "code", e.target.value)} placeholder="예: PT-001" />
                      : <b>{r.code}</b>}
                  </td>
                  <td style={td}>{canWrite ? <input style={inp(160)} value={r.name} onChange={(e) => patch(r.key, "name", e.target.value)} /> : r.name}</td>
                  <td style={td}>{canWrite ? <input style={inp(120)} value={r.bizNo} onChange={(e) => patch(r.key, "bizNo", e.target.value)} /> : (r.bizNo || "-")}</td>
                  <td style={td}>{canWrite ? <input style={inp(140)} value={r.contact} onChange={(e) => patch(r.key, "contact", e.target.value)} /> : (r.contact || "-")}</td>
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
