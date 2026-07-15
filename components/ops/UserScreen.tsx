/**
 * components/ops/UserScreen.tsx  — 화면 user(사용자·권한)
 * 역할: 사용자 목록 조회(ADMIN)·역할/부서/활성 변경(PATCH, ADMIN). 신규 생성·비밀번호는 미구현(Phase 11)
 * 연결: /api/users(GET)·/api/users/[id](PATCH) / /api/departments(GET, 부서 드롭다운) / lib/session(Role)
 * ✅할것: ADMIN만 열람·수정, 변경분만 PATCH→재조회, 입력 피드백·로딩·오류 처리
 * ⛔말것: 사용자 생성 UI 금지, 비밀번호·이메일·이름 편집 금지, 신규 API 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";

const ROLES: Role[] = ["ADMIN", "MANAGER", "EDITOR", "VIEWER"];
interface Dept { id: string; name: string }
interface ServerUser { id: string; email: string; name: string; role: Role; active: boolean; deptId: string | null; deptName: string | null; createdAt: string }
interface EditUser { key: string; id: string; email: string; name: string; role: Role; active: boolean; deptId: string; _dirty?: boolean }

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

export default function UserScreen({ role }: { role: Role }) {
  const canManage = role === "ADMIN";
  const [users, setUsers] = useState<EditUser[]>([]);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canManage) return;
    setErr(null);
    try {
      const [u, d] = await Promise.all([
        getJson<{ users: ServerUser[] }>("/api/users"),
        getJson<{ departments: Dept[] }>("/api/departments"),
      ]);
      setDepts(d.departments);
      setUsers(u.users.map((x) => ({ key: x.id, id: x.id, email: x.email, name: x.name, role: x.role, active: x.active, deptId: x.deptId ?? "" })));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [canManage]);
  useEffect(() => { load(); }, [load]);

  function patch(key: string, field: "role" | "deptId" | "active", value: string | boolean) {
    setUsers((us) => us.map((u) => (u.key === key ? { ...u, [field]: value, _dirty: true } : u)));
  }

  async function save() {
    const edits = users.filter((u) => u._dirty);
    if (edits.length === 0) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      for (const u of edits) {
        const res = await fetch(`/api/users/${u.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: u.role, deptId: u.deptId || null, active: u.active }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`저장 실패(${u.name}): ${j.error?.message}`);
      }
      setMsg(`저장 완료 — ${edits.length}명 변경`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (!canManage) {
    return (
      <>
        <ActionBar title="사용자·권한" sub="운영 › user · ADMIN" help="user" />
        <div className="coming">
          <h2>열람 권한이 없습니다</h2>
          <p>사용자·권한 관리는 <b>ADMIN</b>만 접근할 수 있습니다. (현재 권한: {role})</p>
        </div>
      </>
    );
  }

  const dirtyCount = users.filter((u) => u._dirty).length;

  return (
    <>
      <ActionBar title="사용자·권한" sub="운영 › user · ADMIN" help="user">
        <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}</button>
      </ActionBar>

      <div style={{ padding: "12px 14px" }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}
        <div className="dim" style={{ fontSize: 12, marginBottom: 8 }}>{users.length}명 · 역할·부서·활성만 변경 가능(신규 생성·비밀번호는 인증 도입 후)</div>

        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5, whiteSpace: "nowrap" }}>
            <thead>
              <tr>
                <th style={th}>이름</th><th style={th}>이메일</th><th style={th}>역할</th><th style={th}>부서</th><th style={{ ...th, textAlign: "center" }}>활성</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr><td colSpan={5} className="dim" style={{ padding: 16, textAlign: "center" }}>사용자가 없습니다.</td></tr>
              ) : users.map((u) => (
                <tr key={u.key} style={u._dirty ? rowDirty : u.active ? undefined : { opacity: 0.55 }}>
                  <td style={td}><b>{u.name}</b></td>
                  <td style={{ ...td, color: "var(--dim)" }}>{u.email}</td>
                  <td style={td}>
                    <select style={inp(110)} value={u.role} onChange={(e) => patch(u.key, "role", e.target.value)}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td style={td}>
                    <select style={inp(130)} value={u.deptId} onChange={(e) => patch(u.key, "deptId", e.target.value)}>
                      <option value="">(무소속)</option>
                      {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </td>
                  <td style={{ ...td, textAlign: "center" }}>
                    <input type="checkbox" checked={u.active} onChange={(e) => patch(u.key, "active", e.target.checked)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="note">※ 역할 위계: ADMIN › MANAGER › EDITOR › VIEWER. EDITOR는 자기 부서만 입력 가능하므로 부서 지정을 권장합니다. 비활성 사용자는 로그인 도입(Phase 11) 후 접근이 차단됩니다.</div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 10px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "4px 10px", border: "1px solid var(--border)" };
const inp = (w: number): React.CSSProperties => ({ width: w, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12.5, padding: "3px 6px" });
const rowDirty: React.CSSProperties = { background: "color-mix(in srgb, var(--amber) 10%, transparent)" };
