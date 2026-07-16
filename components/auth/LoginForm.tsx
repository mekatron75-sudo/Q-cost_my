/**
 * components/auth/LoginForm.tsx  — 로그인 폼 (client)
 * 역할: 이메일·비밀번호 입력 → NextAuth signIn(credentials). 성공 시 /home 이동(최초변경 필요 시 layout이 강제 리다이렉트)
 * 연결: next-auth/react(signIn) / app/(auth)/login/page.tsx / lib/auth(authOptions)
 * ✅할것: 실패는 단일 문구("이메일 또는 비밀번호가 올바르지 않습니다") — 계정 존재·비활성 구분 노출 금지. 테마 토큰만 사용
 * ⛔말것: 비밀번호를 상태 외 저장·로그 금지, 실패 원인 세분화 노출 금지
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";

const LOGIN_FAIL = "이메일 또는 비밀번호가 올바르지 않습니다";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await signIn("credentials", { email, password, redirect: false });
      if (!res || res.error || !res.ok) {
        setErr(LOGIN_FAIL); // 단일 문구 — 원인 구분 없음
        return;
      }
      router.push("/home");
      router.refresh();
    } catch {
      setErr(LOGIN_FAIL);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <div className="auth-logo">◼ Q-cost 관리</div>
      <div className="auth-sub">로그인</div>

      {err && <div className="banner" style={{ margin: "0 0 12px" }}>⚠ {err}</div>}

      <label className="auth-field">
        <span>이메일</span>
        <input
          className="auth-input"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
      </label>
      <label className="auth-field">
        <span>비밀번호</span>
        <input
          className="auth-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>

      <button className="btn primary auth-submit" type="submit" disabled={busy || !email || !password}>
        {busy ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
