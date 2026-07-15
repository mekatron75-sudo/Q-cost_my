/**
 * components/frame/ThemeSwitch.tsx
 * 역할: 테마 3종(spay-dark/light/mint) 전환 셀렉트 — data-theme 갱신 + 쿠키 저장(SSR 재적용)
 * 연결: lib/theme.ts(THEMES·THEME_COOKIE) / app/layout.tsx(쿠키를 SSR로 읽어 data-theme)
 * ✅할것: 전환 즉시 document.documentElement.dataset.theme 갱신, 쿠키 1년 유지(path=/)
 * ⛔말것: localStorage 저장 금지(쿠키만), HEX 하드코딩 금지(CSS 변수가 색 담당)
 * 최근변경: 2026-07-15 Phase 3 최초 작성
 * 참고: Setting 테이블 부재로 현재는 쿠키 지속. DB 사용자 설정 저장은 후속 Phase(스키마 결정 후).
 */
"use client";

import { useState } from "react";
import { THEMES, THEME_LABELS, THEME_COOKIE, isThemeName, type ThemeName } from "@/lib/theme";

export default function ThemeSwitch({ initial }: { initial: ThemeName }) {
  const [theme, setTheme] = useState<ThemeName>(initial);

  function change(next: string) {
    if (!isThemeName(next)) return;
    setTheme(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <select
      className="pick"
      value={theme}
      onChange={(e) => change(e.target.value)}
      title="테마"
      aria-label="테마 선택"
    >
      {THEMES.map((t) => (
        <option key={t} value={t}>
          {THEME_LABELS[t]}
        </option>
      ))}
    </select>
  );
}
