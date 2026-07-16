/**
 * components/auth/UserMenu.tsx  — 상단바 사용자 메뉴 (client)
 * 역할: 로그인 사용자 표시(이름·부서·역할)와 로그아웃. signOut 후 /login 이동
 * 연결: components/frame/Topbar(주입) / next-auth/react(signOut)
 * ✅할것: 표시값은 props(서버 세션 실데이터)만, 로그아웃은 signOut({callbackUrl:'/login'})
 * ⛔말것: 여기서 세션·DB 조회 금지(props로만), 역할·이름 하드코딩 금지. onMouseLeave로 닫기 금지(클릭 전 닫힘)
 * 최근변경: 2026-07-16 로그아웃 클릭 불가 수정 — onMouseLeave→외부클릭 감지(mousedown)로 교체
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";

interface UserMenuProps {
  name: string;
  role: string;
  deptName: string | null;
  /** false면 로그인 세션이 아님(개발 고정세션) — 로그아웃 비활성 표시 */
  authenticated: boolean;
}

export default function UserMenu({ name, role, deptName, authenticated }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 외부 클릭 시 닫기(mousedown) — onMouseLeave는 트리거→항목 이동 중 click 전에 닫혀 로그아웃이 눌리지 않음
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  if (!authenticated) {
    // 개발 고정세션: 실제 로그아웃 대상이 없으므로 라벨만 표시
    return (
      <span className="dim" style={{ fontSize: 12 }}>
        {name} · {role}
      </span>
    );
  }

  return (
    <div className="user-menu" ref={ref}>
      <button className="user-menu-trigger" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        <span className="user-menu-name">{name}</span>
        <span className="dim" style={{ fontSize: 11 }}>
          {deptName ? `${deptName} · ` : ""}{role}
        </span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="user-menu-pop" role="menu">
          <button className="user-menu-item" role="menuitem" onClick={() => signOut({ callbackUrl: "/login" })}>
            로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
