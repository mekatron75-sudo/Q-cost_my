/**
 * components/master/RateScreen.tsx  — 화면 rate(임률·단가 마스터, 🔒기밀)
 * 역할: 기밀 임률/단가 조회(MANAGER)/편집·Import·Export(ADMIN). 권한 미달(VIEWER·EDITOR)은 열람 차단 안내
 * 연결: /api/rates(GET·PUT)·/api/rates/import·/api/rates/export / lib/session(Role) / DB구성 RateItem(@@unique plantId,code, isConfidential)
 * ✅할것: MANAGER 미만은 API 호출 없이 차단 안내, ADMIN만 편집/Import/Export 노출, PUT은 신규+수정만 upsert
 * ⛔말것: Export 버튼은 ADMIN에게만 노출(서버도 403 강제), code 값 수정 전송 금지(생성 시만·upsert 키), isConfidential 관여 금지(서버 강제)
 * 최근변경: 2026-07-16 Phase 12a — Export 버튼(ADMIN) 추가
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import ConfidentialBanner from "@/components/common/ConfidentialBanner";
import type { Role } from "@/lib/session";

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };
type Group = "S" | "CONTAINER";
const GROUPS: { key: Group; label: string }[] = [{ key: "S", label: "기준(S)" }, { key: "CONTAINER", label: "용기단가" }];

interface ServerItem { id: string; group: Group; code: string; name: string; value: number | null; unit: string | null; note: string | null }
interface EditRow {
  key: string; id?: string; _new?: boolean; _dirty?: boolean;
  group: Group; code: string; name: string; value: string; unit: string; note: string;
}

let keySeq = 0;
const newKey = () => `r${++keySeq}`;
const nz = (v: string | null): string => v ?? "";
const s = (v: number | null): string => (v === null || v === undefined ? "" : String(v));
const nOrNull = (v: string): number | null => (v.trim() === "" ? null : Number(v));

function toEdit(it: ServerItem): EditRow {
  return { key: newKey(), id: it.id, group: it.group, code: it.code, name: it.name, value: s(it.value), unit: nz(it.unit), note: nz(it.note) };
}

export default function RateScreen({ plantId, role }: { plantId: string; role: Role }) {
  const canView = RANK[role] >= RANK.MANAGER;
  const canWrite = role === "ADMIN";
  const [rows, setRows] = useState<EditRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    if (!canView) return;
    setErr(null);
    try {
      const r = await fetch(`/api/rates?plantId=${plantId}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
      setRows((j.data.items as ServerItem[]).map(toEdit));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, canView]);
  useEffect(() => { load(); }, [load]);

  function patch(key: string, field: keyof EditRow, value: string) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }
  function addRow() {
    setRows((rs) => [{ key: newKey(), _new: true, group: "S", code: "", name: "", value: "", unit: "", note: "" }, ...rs]);
  }
  function removeNew(row: EditRow) { if (row._new) setRows((rs) => rs.filter((r) => r.key !== row.key)); }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    const changed = rows.filter((r) => r._new || r._dirty);
    if (changed.length === 0) { setBusy(false); return; }
    const invalid = changed.find((r) => !r.code.trim() || !r.name.trim());
    if (invalid) { setErr("코드·항목명은 필수입니다"); setBusy(false); return; }
    const badNum = changed.find((r) => r.value.trim() !== "" && Number.isNaN(Number(r.value)));
    if (badNum) { setErr(`값이 숫자가 아닙니다: ${badNum.code}`); setBusy(false); return; }
    try {
      const items = changed.map((r) => ({
        group: r.group, code: r.code.trim(), name: r.name.trim(),
        value: nOrNull(r.value), unit: r.unit.trim() || null, note: r.note.trim() || null,
      }));
      const res = await fetch("/api/rates", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plantId, items }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`저장 완료 — ${j.data.upserted}건 반영`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function onImportFile(f: File) {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", f);
      if (plantId) fd.append("plantId", plantId);
      const r = await fetch("/api/rates/import", { method: "POST", body: fd });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`Import 완료 — ${j.data.upserted}건 반영(임률_단가표 시트)`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  const dirtyCount = rows.filter((r) => r._new || r._dirty).length;

  if (!canView) {
    return (
      <>
        <ActionBar title="임률·단가 마스터" sub={`마스터 › rate · 조회 MANAGER / 쓰기 ADMIN`} help="rate" />
        <ConfidentialBanner />
        <div className="coming">
          <h2>🔒 열람 권한이 없습니다</h2>
          <p>임률·단가는 기밀 정보로 <b>MANAGER 이상</b>만 열람할 수 있습니다. (현재 권한: {role})</p>
          <p>필요 시 조직 관리자에게 권한을 요청하세요.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <ActionBar title="임률·단가 마스터" sub={`마스터 › rate · ${canWrite ? "쓰기 ADMIN" : "조회 " + role}`} help="rate">
        {canWrite && <a className="btn export" href={`/api/rates/export?plantId=${plantId}`}>⬇ Export</a>}
        {canWrite && <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}>⬆ Import</button>}
        {canWrite && <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}</button>}
      </ActionBar>
      <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f); }} />
      <ConfidentialBanner />

      <div style={{ padding: "12px 14px" }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          {canWrite && <button className="btn" onClick={addRow} disabled={busy}>＋ 항목 추가</button>}
          <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>
            {rows.length}개 항목{!canWrite && " · 읽기 전용"}
          </span>
        </div>

        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap", width: "100%" }}>
            <thead>
              <tr>
                {[canWrite ? "" : null, "구분", "코드", "항목명", "값", "단위", "비고"].filter((h) => h !== null).map((h, i) => (
                  <th key={i} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={canWrite ? 7 : 6} className="dim" style={{ padding: 16, textAlign: "center" }}>임률·단가 항목이 없습니다. {canWrite ? "[＋ 항목 추가] 또는 [Import]" : ""}</td></tr>
              ) : rows.map((r) => (
                <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : undefined}>
                  {canWrite && <td style={{ ...td, textAlign: "center" }}>{r._new ? <button className="btn" style={miniBtn} onClick={() => removeNew(r)} title="추가 취소">✕</button> : null}</td>}
                  <td style={td}>
                    {canWrite ? (
                      <select style={inp(90)} value={r.group} onChange={(e) => patch(r.key, "group", e.target.value)}>
                        {GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                      </select>
                    ) : (GROUPS.find((g) => g.key === r.group)?.label ?? r.group)}
                  </td>
                  <td style={td}>
                    {canWrite && r._new
                      ? <input style={inp(90)} value={r.code} onChange={(e) => patch(r.key, "code", e.target.value)} placeholder="예: S6" />
                      : <b>{r.code}</b>}
                  </td>
                  <td style={td}>{canWrite ? <input style={inp(200)} value={r.name} onChange={(e) => patch(r.key, "name", e.target.value)} /> : r.name}</td>
                  <td style={{ ...td, textAlign: "right" }}>{canWrite ? <input style={inpN} value={r.value} onChange={(e) => patch(r.key, "value", e.target.value)} /> : (r.value === "" ? "-" : Number(r.value).toLocaleString("ko-KR", { maximumFractionDigits: 4 }))}</td>
                  <td style={td}>{canWrite ? <input style={inp(90)} value={r.unit} onChange={(e) => patch(r.key, "unit", e.target.value)} /> : (r.unit || "-")}</td>
                  <td style={{ ...td, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", color: "var(--dim)" }}>{canWrite ? <input style={inp(220)} value={r.note} onChange={(e) => patch(r.key, "note", e.target.value)} /> : (r.note || "-")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="note">
          ※ 기밀 마스터 — 코드 값은 생성 시에만 지정(upsert 키). 저장은 신규·수정 항목만 반영됩니다. Export(ADMIN)는 CONFIDENTIAL 2시트 xlsx이며 편집 후 Import로 재투입 가능합니다.
        </div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
const inp = (w: number): React.CSSProperties => ({ width: w, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12, padding: "3px 6px" });
const inpN: React.CSSProperties = { ...inp(96), textAlign: "right" };
const miniBtn: React.CSSProperties = { height: 22, padding: "0 7px", fontSize: 11 };
const rowNew: React.CSSProperties = { background: "color-mix(in srgb, var(--ok) 8%, transparent)" };
const rowDirty: React.CSSProperties = { background: "color-mix(in srgb, var(--amber) 10%, transparent)" };
