/**
 * components/auth/ChangePasswordForm.tsx  — 비밀번호 변경 폼 (client)
 * 역할: 현재(임시)·새 비밀번호 입력 → PATCH /api/users/me/password. 성공 시 /home 이동
 * 연결: app/(auth)/change-password/page.tsx / app/api/users/me/password / lib/auth(PASSWORD_MIN_LEN)
 * ✅할것: 새 비밀번호 12자 이상·확인 일치 클라이언트 검증(서버가 정본), 테마 토큰만 사용
 * ⛔말것: 비밀번호를 상태 외 저장·로그 금지
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const MIN = 12;

export default function ChangePasswordForm({ forced }: { forced: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (next.length < MIN) { setErr(`새 비밀번호는 최소 ${MIN}자 이상이어야 합니다`); return; }
    if (next !== confirm) { setErr("새 비밀번호 확인이 일치하지 않습니다"); return; }
    if (next === current) { setErr("새 비밀번호가 현재 비밀번호와 같습니다"); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/users/me/password", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error?.message ?? "변경 실패");
      router.push("/home");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <div className="auth-logo">◼ Q-cost 관리</div>
      <div className="auth-sub">비밀번호 변경</div>
      {forced && (
        <div className="note" style={{ padding: "0 0 10px", color: "var(--amber)" }}>
          최초 로그인입니다. 계속하려면 임시 비밀번호를 변경하세요.
        </div>
      )}

      {err && <div className="banner" style={{ margin: "0 0 12px" }}>⚠ {err}</div>}

      <label className="auth-field">
        <span>현재(임시) 비밀번호</span>
        <input className="auth-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoFocus />
      </label>
      <label className="auth-field">
        <span>새 비밀번호 ({MIN}자 이상)</span>
        <input className="auth-input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={MIN} />
      </label>
      <label className="auth-field">
        <span>새 비밀번호 확인</span>
        <input className="auth-input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={MIN} />
      </label>

      <button className="btn primary auth-submit" type="submit" disabled={busy || !current || !next || !confirm}>
        {busy ? "변경 중…" : "비밀번호 변경"}
      </button>
    </form>
  );
}
