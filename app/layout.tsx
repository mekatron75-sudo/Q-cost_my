/**
 * app/layout.tsx
 * 역할: Q-cost SaaS 루트 레이아웃 — html[data-theme]를 쿠키에서 SSR 반영(FOUC 방지), Pretendard 로드, globals.css
 * 연결: components/frame/ThemeSwitch(THEME_COOKIE 기록) / app/(main)/layout.tsx(AppFrame) / lib/theme.ts
 * ✅할것: 테마는 쿠키에서만 SSR 결정(기본 spay-dark), body 스크롤 금지(.app-main 내부 스크롤)
 * ⛔말것: localStorage 테마 저장 금지, 여기서 DB 조회 금지(프레임은 (main)/layout.tsx가 담당)
 * 최근변경: 2026-08-24 <html>에 suppressHydrationWarning 추가 — 브라우저 확장(비번관리자 등)이 hydration 전 <html>에 속성을 주입해 발생하는
 *           오탐 hydration mismatch 경고 억제(React 공식 권장 대응). 실제 데이터/로직 버그는 여전히 감지됨(이 태그 1단계에만 국한)
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { THEME_COOKIE, DEFAULT_THEME, isThemeName } from "@/lib/theme";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Q-cost 관리 SaaS",
  description: "품질비용(Q-cost) 관리 — 엑셀 Import로 자동 생성되는 성과 대시보드",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieTheme = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isThemeName(cookieTheme) ? cookieTheme : DEFAULT_THEME;

  return (
    <html lang="ko" data-theme={theme} suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
