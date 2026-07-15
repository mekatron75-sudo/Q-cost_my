/**
 * components/ops/OrgScreen.tsx  — 화면 org(조직 관리: 공장·부서)
 * 역할: 공장(Plant)·부서(Department) 조회(VIEWER)·생성/수정/삭제(ADMIN). 참조 있으면 삭제 409 안내
 * 연결: /api/plants(GET·POST)·/api/plants/[id](PATCH·DELETE) / /api/departments(GET·POST)·/api/departments/[id](PATCH·DELETE) / lib/session(Role)
 * ✅할것: ADMIN만 쓰기 UI 노출, 저장=신규 POST+수정 PATCH 일괄→재조회, 삭제 409 사용자 안내
 * ⛔말것: 신규 API 금지, 부서 GET 계약 회귀 금지, orgId·계산값 관여 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";

interface PlantRow { key: string; id?: string; _new?: boolean; _dirty?: boolean; name: string }
interface DeptRow { key: string; id?: string; _new?: boolean; _dirty?: boolean; name: string; sortNo: string }

let seq = 0;
const nk = () => `o${++seq}`;
async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

export default function OrgScreen({ role }: { role: Role }) {
  const canWrite = role === "ADMIN";
  const [plants, setPlants] = useState<PlantRow[]>([]);
  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const [p, d] = await Promise.all([
        getJson<{ plants: { id: string; name: string }[] }>("/api/plants"),
        getJson<{ departments: { id: string; name: string; sortNo: number }[] }>("/api/departments"),
      ]);
      setPlants(p.plants.map((x) => ({ key: nk(), id: x.id, name: x.name })));
      setDepts(d.departments.map((x) => ({ key: nk(), id: x.id, name: x.name, sortNo: String(x.sortNo) })));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // ── 공장 ─────────────────────────────
  function patchPlant(key: string, name: string) {
    setPlants((rs) => rs.map((r) => (r.key === key ? { ...r, name, _dirty: !r._new } : r)));
  }
  function addPlant() { setPlants((rs) => [...rs, { key: nk(), _new: true, name: "" }]); }
  async function delPlant(row: PlantRow) {
    if (row._new) { setPlants((rs) => rs.filter((r) => r.key !== row.key)); return; }
    if (!confirm(`공장 '${row.name}'을 삭제할까요?`)) return;
    await doDelete(`/api/plants/${row.id}`, () => setPlants((rs) => rs.filter((r) => r.key !== row.key)), `공장 '${row.name}' 삭제됨`);
  }
  async function savePlants() {
    const news = plants.filter((r) => r._new), edits = plants.filter((r) => !r._new && r._dirty && r.id);
    if ([...news, ...edits].some((r) => !r.name.trim())) { setErr("공장명은 필수입니다"); return; }
    await batchSave(
      news.map((r) => () => fetch("/api/plants", { method: "POST", headers: H, body: JSON.stringify({ name: r.name.trim() }) })),
      edits.map((r) => () => fetch(`/api/plants/${r.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ name: r.name.trim() }) })),
      `공장 저장 — 신규 ${news.length} · 수정 ${edits.length}`,
    );
  }

  // ── 부서 ─────────────────────────────
  function patchDept(key: string, field: "name" | "sortNo", value: string) {
    setDepts((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }
  function addDept() { setDepts((rs) => [...rs, { key: nk(), _new: true, name: "", sortNo: "0" }]); }
  async function delDept(row: DeptRow) {
    if (row._new) { setDepts((rs) => rs.filter((r) => r.key !== row.key)); return; }
    if (!confirm(`부서 '${row.name}'을 삭제할까요?`)) return;
    await doDelete(`/api/departments/${row.id}`, () => setDepts((rs) => rs.filter((r) => r.key !== row.key)), `부서 '${row.name}' 삭제됨`);
  }
  async function saveDepts() {
    const news = depts.filter((r) => r._new), edits = depts.filter((r) => !r._new && r._dirty && r.id);
    if ([...news, ...edits].some((r) => !r.name.trim())) { setErr("부서명은 필수입니다"); return; }
    const bodyOf = (r: DeptRow) => ({ name: r.name.trim(), sortNo: Number(r.sortNo) || 0 });
    await batchSave(
      news.map((r) => () => fetch("/api/departments", { method: "POST", headers: H, body: JSON.stringify(bodyOf(r)) })),
      edits.map((r) => () => fetch(`/api/departments/${r.id}`, { method: "PATCH", headers: H, body: JSON.stringify(bodyOf(r)) })),
      `부서 저장 — 신규 ${news.length} · 수정 ${edits.length}`,
    );
  }

  // ── 공통 ─────────────────────────────
  async function doDelete(url: string, onOk: () => void, okMsg: string) {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await fetch(url, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      onOk(); setMsg(okMsg);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function batchSave(creates: (() => Promise<Response>)[], updates: (() => Promise<Response>)[], okMsg: string) {
    setBusy(true); setErr(null); setMsg(null);
    try {
      for (const fn of [...creates, ...updates]) {
        const res = await fn();
        const j = await res.json();
        if (!j.ok) throw new Error(j.error?.message);
      }
      setMsg(okMsg); await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const plantDirty = plants.filter((r) => r._new || r._dirty).length;
  const deptDirty = depts.filter((r) => r._new || r._dirty).length;

  return (
    <>
      <ActionBar title="조직 관리" sub={`운영 › org · ${canWrite ? "ADMIN" : "조회 " + role}`} help="org" />

      <div style={{ padding: "12px 14px", maxWidth: 760 }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}

        {/* 공장 */}
        <section style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <h3 style={h3}>🏭 공장 (Plant)</h3>
            {canWrite && <button className="btn" onClick={addPlant} disabled={busy}>＋ 공장 추가</button>}
            {canWrite && <button className="btn primary" onClick={savePlants} disabled={busy || plantDirty === 0}>💾 저장{plantDirty ? ` (${plantDirty})` : ""}</button>}
            <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>{plants.length}개</span>
          </div>
          <div style={box}>
            <table className="tbl" style={tbl}>
              <thead><tr>{[canWrite ? "" : null, "공장명"].filter((x) => x !== null).map((h, i) => <th key={i} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {plants.length === 0 ? <tr><td colSpan={canWrite ? 2 : 1} className="dim" style={empty}>공장이 없습니다.</td></tr>
                  : plants.map((r) => (
                    <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : undefined}>
                      {canWrite && <td style={{ ...td, width: 40, textAlign: "center" }}><button className="btn" style={miniBtn} onClick={() => delPlant(r)} disabled={busy} title="삭제">✕</button></td>}
                      <td style={td}>{canWrite ? <input style={inp(260)} value={r.name} onChange={(e) => patchPlant(r.key, e.target.value)} placeholder="예: 당진공장" /> : r.name}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 부서 */}
        <section>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <h3 style={h3}>🗂 부서 (Department)</h3>
            {canWrite && <button className="btn" onClick={addDept} disabled={busy}>＋ 부서 추가</button>}
            {canWrite && <button className="btn primary" onClick={saveDepts} disabled={busy || deptDirty === 0}>💾 저장{deptDirty ? ` (${deptDirty})` : ""}</button>}
            <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>{depts.length}개</span>
          </div>
          <div style={box}>
            <table className="tbl" style={tbl}>
              <thead><tr>{[canWrite ? "" : null, "부서명", "정렬"].filter((x) => x !== null).map((h, i) => <th key={i} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {depts.length === 0 ? <tr><td colSpan={canWrite ? 3 : 2} className="dim" style={empty}>부서가 없습니다.</td></tr>
                  : depts.map((r) => (
                    <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : undefined}>
                      {canWrite && <td style={{ ...td, width: 40, textAlign: "center" }}><button className="btn" style={miniBtn} onClick={() => delDept(r)} disabled={busy} title="삭제">✕</button></td>}
                      <td style={td}>{canWrite ? <input style={inp(220)} value={r.name} onChange={(e) => patchDept(r.key, "name", e.target.value)} placeholder="예: 품질" /> : r.name}</td>
                      <td style={{ ...td, width: 90 }}>{canWrite ? <input style={{ ...inp(64), textAlign: "right" }} value={r.sortNo} onChange={(e) => patchDept(r.key, "sortNo", e.target.value)} /> : r.sortNo}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
        <div className="note">※ 참조 데이터(비용 원장·소속 사용자 등)가 있는 공장·부서는 삭제할 수 없습니다(409). 부서 정렬은 집계·드롭다운 순서에 사용됩니다.</div>
      </div>
    </>
  );
}

const H = { "Content-Type": "application/json" } as const;
const h3: React.CSSProperties = { fontSize: 13.5, fontWeight: 800 };
const box: React.CSSProperties = { border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" };
const tbl: React.CSSProperties = { width: "100%", fontSize: 12.5 };
const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 10px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "4px 10px", border: "1px solid var(--border)" };
const empty: React.CSSProperties = { padding: 14, textAlign: "center" };
const inp = (w: number): React.CSSProperties => ({ width: w, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12.5, padding: "3px 6px" });
const miniBtn: React.CSSProperties = { height: 22, padding: "0 7px", fontSize: 11 };
const rowNew: React.CSSProperties = { background: "color-mix(in srgb, var(--ok) 8%, transparent)" };
const rowDirty: React.CSSProperties = { background: "color-mix(in srgb, var(--amber) 10%, transparent)" };
