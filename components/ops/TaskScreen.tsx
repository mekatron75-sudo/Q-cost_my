/**
 * components/ops/TaskScreen.tsx  — 화면 task(과제 현황) 인라인 편집 그리드
 * 역할: 부서별 개선과제 조회(전 역할)/신규·수정·삭제(EDITOR+). EDITOR는 자기 부서 건만 쓰기
 * 연결: /api/tasks(GET·POST)·[id](PATCH·DELETE) / /api/departments(드롭다운) / lib/session(Role)
 * ✅할것: 저장=신규 POST + 수정 PATCH 일괄→재조회. 삭제·수정은 서버가 최종 가드(403), 화면은 사전 안내만
 * ⛔말것: localStorage·목업 금지. 서버 가드 우회 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase C 최초 작성
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };
type Status = "OPEN" | "IN_PROGRESS" | "DONE";
const STATUSES: { key: Status; label: string }[] = [
  { key: "OPEN", label: "대기" }, { key: "IN_PROGRESS", label: "진행중" }, { key: "DONE", label: "완료" },
];

interface Dept { id: string; name: string }
interface ServerTask {
  id: string; deptId: string; deptName: string; title: string; category: string | null;
  ownerName: string; dueDate: string | null; progressPct: number; status: Status;
}
interface EditRow {
  key: string; id?: string; _new?: boolean; _dirty?: boolean;
  deptId: string; title: string; category: string; ownerName: string;
  dueDate: string; progressPct: string; status: Status;
}

let keySeq = 0;
const newKey = () => `tk${++keySeq}`;
const nz = (v: string | null): string => v ?? "";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

function toEdit(t: ServerTask): EditRow {
  return {
    key: newKey(), id: t.id, deptId: t.deptId, title: t.title, category: nz(t.category),
    ownerName: t.ownerName, dueDate: nz(t.dueDate), progressPct: String(t.progressPct), status: t.status,
  };
}

export default function TaskScreen({ role, deptId }: { role: Role; deptId: string | null }) {
  const canWrite = RANK[role] >= RANK.EDITOR;
  const [depts, setDepts] = useState<Dept[]>([]);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const deptWritable = (rowDeptId: string): boolean => {
    if (RANK[role] >= RANK.MANAGER) return true;
    if (role === "EDITOR") return !!deptId && rowDeptId === deptId;
    return false;
  };

  const load = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ tasks: ServerTask[] }>("/api/tasks");
      setRows(d.tasks.map(toEdit));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => {
    getJson<{ departments: Dept[] }>("/api/departments").then((d) => setDepts(d.departments)).catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const deptById = useMemo(() => new Map(depts.map((d) => [d.id, d.name])), [depts]);

  function patch(key: string, field: keyof EditRow, value: string) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }

  function addRow() {
    const defaultDept = (role === "EDITOR" ? deptId : depts[0]?.id) ?? "";
    setRows((rs) => [
      { key: newKey(), _new: true, deptId: defaultDept, title: "", category: "", ownerName: "", dueDate: "", progressPct: "0", status: "OPEN" },
      ...rs,
    ]);
  }

  function deleteBlockReason(r: EditRow): string | null {
    if (r._new) return null;
    if (!deptWritable(r.deptId)) return "자기 부서 과제만 삭제할 수 있습니다 (EDITOR)";
    return null;
  }

  async function removeRow(row: EditRow) {
    if (row._new) { setRows((rs) => rs.filter((r) => r.key !== row.key)); return; }
    const blocked = deleteBlockReason(row);
    if (blocked) { setErr(blocked); return; }
    if (!confirm(`과제 "${row.title}"를 삭제할까요?`)) return;
    setErr(null); setMsg(null);
    try {
      const r = await fetch(`/api/tasks/${row.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRows((rs) => rs.filter((r2) => r2.key !== row.key));
      setMsg(`과제 "${row.title}" 삭제됨`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }

  function bodyOf(r: EditRow) {
    return {
      deptId: r.deptId, title: r.title.trim(), category: r.category.trim() || null,
      ownerName: r.ownerName.trim(), dueDate: r.dueDate || null,
      progressPct: Number(r.progressPct || 0), status: r.status,
    };
  }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    const news = rows.filter((r) => r._new);
    const edits = rows.filter((r) => !r._new && r._dirty && r.id);
    const invalid = [...news, ...edits].find((r) => !r.deptId || !r.title.trim() || !r.ownerName.trim());
    if (invalid) { setErr("부서·과제명·책임자는 필수입니다"); setBusy(false); return; }
    try {
      for (const r of news) {
        const res = await fetch("/api/tasks", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bodyOf(r)),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`신규 저장 실패: ${j.error?.message}`);
      }
      for (const r of edits) {
        const res = await fetch(`/api/tasks/${r.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bodyOf(r)),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`수정 저장 실패: ${j.error?.message}`);
      }
      setMsg(`저장 완료 — 신규 ${news.length} · 수정 ${edits.length}`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const dirtyCount = rows.filter((r) => r._new || r._dirty).length;

  return (
    <>
      <ActionBar title="과제 현황" sub={`분석 › task · ${canWrite ? "쓰기 EDITOR+" : "조회 " + role}`} help="task">
        {canWrite && <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}</button>}
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          {canWrite && <button className="btn" onClick={addRow} disabled={busy}>＋ 과제 추가</button>}
          <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>{rows.length}건</span>
        </div>
        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap", width: "100%" }}>
            <thead>
              <tr>
                {["", "부서", "과제명", "분류", "책임자", "기한", "진행률", "상태"].map((h, i) => <th key={i} style={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={8} className="dim" style={{ padding: 16, textAlign: "center" }}>과제가 없습니다.{canWrite && " [＋ 과제 추가]"}</td></tr>
              ) : rows.map((r) => {
                const writable = r._new || deptWritable(r.deptId);
                return (
                  <tr key={r.key} style={r._new ? rowNew : r._dirty ? rowDirty : undefined}>
                    <td style={td}>
                      {(() => {
                        const reason = deleteBlockReason(r);
                        return canWrite ? (
                          <button className="btn" style={miniBtn} onClick={() => removeRow(r)} disabled={reason !== null} title={reason ?? "삭제"}>✕</button>
                        ) : null;
                      })()}
                    </td>
                    <td style={td}>
                      {canWrite && writable ? (
                        <select style={inp(78)} value={r.deptId} onChange={(e) => patch(r.key, "deptId", e.target.value)}>
                          {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                      ) : (deptById.get(r.deptId) ?? r.deptId)}
                    </td>
                    <td style={td}>{canWrite && writable ? <input style={inp(200)} value={r.title} onChange={(e) => patch(r.key, "title", e.target.value)} /> : r.title}</td>
                    <td style={td}>{canWrite && writable ? <input style={inp(100)} value={r.category} onChange={(e) => patch(r.key, "category", e.target.value)} /> : (r.category || "-")}</td>
                    <td style={td}>{canWrite && writable ? <input style={inp(90)} value={r.ownerName} onChange={(e) => patch(r.key, "ownerName", e.target.value)} /> : r.ownerName}</td>
                    <td style={td}>{canWrite && writable ? <input style={inp(110)} value={r.dueDate} onChange={(e) => patch(r.key, "dueDate", e.target.value)} placeholder="YYYY-MM-DD" /> : (r.dueDate || "-")}</td>
                    <td style={td}>{canWrite && writable ? <input style={inpN} value={r.progressPct} onChange={(e) => patch(r.key, "progressPct", e.target.value)} /> : `${r.progressPct}%`}</td>
                    <td style={td}>
                      {canWrite && writable ? (
                        <select style={inp(80)} value={r.status} onChange={(e) => patch(r.key, "status", e.target.value)}>
                          {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                        </select>
                      ) : <span className="badge">{STATUSES.find((s) => s.key === r.status)?.label}</span>}
                    </td>
                  </tr>
                );
              })}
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
const inpN: React.CSSProperties = { ...inp(56), textAlign: "right" };
const miniBtn: React.CSSProperties = { height: 22, padding: "0 7px", fontSize: 11 };
const rowNew: React.CSSProperties = { background: "color-mix(in srgb, var(--ok) 8%, transparent)" };
const rowDirty: React.CSSProperties = { background: "color-mix(in srgb, var(--amber) 10%, transparent)" };
