/**
 * app/layout.tsx
 * 역할: 전역 레이아웃 — 테마 SSR 반영(FOUC 방지), Pretendard, Topbar+Sidebar 프레임(레이아웃 7규칙 ①②③)
 * 연결: Setting(theme·companyDisplayName) DB 직접 조회 → html[data-theme] / Topbar·Sidebar
 * ✅할것: 테마는 렌더 전에 html 속성으로 지정(F6), 콘텐츠는 app-main 내부 스크롤
 * ⛔말것: localStorage 테마 저장 금지, body 스크롤 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { isThemeName, type ThemeName } from "@/lib/theme";
import Topbar from "@/components/layout/Topbar";
import Sidebar from "@/components/layout/Sidebar";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "KPI Board — 성과지표 관리",
  description: "엑셀 Import로 자동 생성되는 성과 대시보드",
};

export const dynamic = "force-dynamic";

async function loadSettings(): Promise<{ theme: ThemeName; companyName: string }> {
  try {
    const settings = await prisma.setting.findMany({ where: { companyId: 1 } });
    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    const theme = isThemeName(map.theme ?? "") ? (map.theme as ThemeName) : "blue";
    return { theme, companyName: map.companyDisplayName ?? "(주)데모전자" };
  } catch {
    return { theme: "blue", companyName: "(주)데모전자" };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { theme, companyName } = await loadSettings();
  return (
    <html lang="ko" data-theme={theme}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        <div className="app-frame">
          <Topbar companyName={companyName} />
          <Sidebar />
          <main className="app-main">{children}</main>
        </div>
      </body>
    </html>
  );
}
