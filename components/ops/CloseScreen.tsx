/**
 * components/ops/CloseScreen.tsx  — 화면 close(월마감)
 * 역할: 연 12개월 마감상태 조회(MANAGER)·마감(MANAGER)·재오픈(ADMIN, 사유필수). 마감 시 해당월 cost/sales 쓰기 423
 * 연결: /api/close(GET·POST)·/api/close/[yearMonth](DELETE) / lib/session(Role) / DB구성 MonthClose
 * ✅할것: MANAGER 미만 열람 차단 안내, 마감=POST·재오픈=DELETE(사유 prompt)→재조회, 입력 피드백·로딩·오류 처리
 * ⛔말것: 신규 API 금지, 계산값 관여 금지, 사유 없는 재오픈 전송 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import type { Role } from "@/lib/session";

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };
interface CloseRow { yearMonth: string; month: number; closed: boolean; closedAt: string | null; closedBy: string | null }

export default function CloseScreen({ plantId, role }: { plantId: string; role: Role }) {
  const canView = RANK[role] >= RANK.MANAGER;
  const canClose = RANK[role] >= RANK.MANAGER;
  const canReopen = role === "ADMIN";
  const [year, setYear] = useState(2026);
  const [rows, setRows] = useState<CloseRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!canView) return;
    setErr(null);
    try {
      const r = await fetch(`/api/close?plantId=${plantId}&year=${year}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
      setRows(j.data.rows as CloseRow[]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, year, canView]);
  useEffect(() => { load(); }, [load]);

  async function closeMonth(row: CloseRow) {
    if (!confirm(`${row.yearMonth}월을 마감할까요?\n마감 후 해당월 비용·매출 입력이 잠깁니다(423).`)) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/close", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plantId, yearMonth: row.yearMonth }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`${row.yearMonth}월 마감 완료`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function reopenMonth(row: CloseRow) {
    const reason = prompt(`${row.yearMonth}월 재오픈 사유를 입력하세요(필수):`);
    if (reason === null) return;
    if (!reason.trim()) { setErr("재오픈 사유는 필수입니다"); return; }
    setBusy(true); setErr(null); setMsg(null);
    try {
      const r = await fetch(`/api/close/${row.yearMonth}?plantId=${plantId}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setMsg(`${row.yearMonth}월 재오픈 완료`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (!canView) {
    return (
      <>
        <ActionBar title="월마감" sub="운영 › close · MANAGER" help="close" />
        <div className="coming">
          <h2>열람 권한이 없습니다</h2>
          <p>월마감 상태는 <b>MANAGER 이상</b>만 조회할 수 있습니다. (현재 권한: {role})</p>
        </div>
      </>
    );
  }

  const closedCount = rows.filter((r) => r.closed).length;

  return (
    <>
      <ActionBar title="월마감" sub={`운영 › close · 마감 MANAGER / 재오픈 ADMIN`} help="close">
        <select className="pick" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[2024, 2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
      </ActionBar>

      <div style={{ padding: "12px 14px", maxWidth: 720 }}>
        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 0, marginBottom: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}
        <div className="dim" style={{ fontSize: 12, marginBottom: 8 }}>{year}년 · 마감 {closedCount}/12개월</div>

        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
          <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
            <thead>
              <tr>
                <th style={th}>월</th><th style={th}>상태</th><th style={th}>마감일시</th><th style={{ ...th, textAlign: "right" }}>작업</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.yearMonth}>
                  <td style={td}><b>{r.month}월</b> <span className="dim" style={{ fontSize: 11 }}>({r.yearMonth})</span></td>
                  <td style={td}><span className={`badge ${r.closed ? "b-dg" : "b-ok"}`}>{r.closed ? "🔒 마감" : "열림"}</span></td>
                  <td style={{ ...td, color: "var(--dim)" }}>{r.closedAt ? new Date(r.closedAt).toLocaleString("ko-KR") : "-"}</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    {r.closed
                      ? (canReopen ? <button className="btn" style={miniBtn} onClick={() => reopenMonth(r)} disabled={busy}>🔓 재오픈</button> : <span className="dim" style={{ fontSize: 11 }}>ADMIN만</span>)
                      : (canClose ? <button className="btn primary" style={miniBtn} onClick={() => closeMonth(r)} disabled={busy}>🗓 마감</button> : null)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="note">※ 마감 시 해당월 비용·매출 입력이 423으로 잠깁니다. 재오픈은 ADMIN만 가능하며 사유가 감사로그에 기록됩니다.</div>
      </div>
    </>
  );
}

const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "6px 10px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "5px 10px", border: "1px solid var(--border)" };
const miniBtn: React.CSSProperties = { height: 24, padding: "0 10px", fontSize: 11.5 };
