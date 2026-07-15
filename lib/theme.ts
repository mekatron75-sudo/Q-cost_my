/**
 * lib/theme.ts
 * 역할: 테마 3종(spay-dark/light/mint) SSoT — 기획화면_qcost_v7 CSS변수와 동일. 쿠키 키·차트 팔레트 포함
 * 연결: styles/globals.css(변수값 일치 유지) / components/frame/ThemeSwitch(전환·쿠키) / app/layout.tsx(SSR data-theme)
 * ✅할것: 색 변경 시 globals.css와 이 파일 동시 갱신 / 차트는 THEME_COLORS.palette·category만 사용
 * ⛔말것: 컴포넌트에 HEX 직접 사용 금지, localStorage 저장 금지(테마 지속은 쿠키 THEME_COOKIE)
 * 최근변경: 2026-07-15 Phase 3 — 레거시 blue/emerald/light → Q-cost spay-dark/light/mint 교체
 */

export const THEMES = ["spay-dark", "spay-light", "spay-mint"] as const;
export type ThemeName = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeName = "spay-dark";

/** SSR에서 data-theme를 세팅하기 위해 읽는 쿠키(app/layout.tsx). localStorage 대체. */
export const THEME_COOKIE = "qcost-theme";

export const THEME_LABELS: Record<ThemeName, string> = {
  "spay-dark": "🎨 삼성페이 Dark",
  "spay-light": "🎨 삼성페이 Light",
  "spay-mint": "🎨 삼성페이 Mint",
};

interface ThemeColors {
  bg: string;
  surface: string;
  border: string;
  text: string;
  dim: string;
  accent: string;
  amber: string;
  danger: string;
  ok: string;
  /** PAF 카테고리 색(A/P/IF/EF) — 테마 무관 고정 */
  category: { A: string; P: string; IF: string; EF: string };
  /** 다색 시리즈 팔레트(막대·도넛) */
  palette: string[];
}

const CATEGORY = { A: "#1e6fff", P: "#2dd4a7", IF: "#ffc542", EF: "#ff5a5f" } as const;

export const THEME_COLORS: Record<ThemeName, ThemeColors> = {
  "spay-dark": {
    bg: "#0b0e14",
    surface: "#161b26",
    border: "#232a38",
    text: "#e6eaf2",
    dim: "#8a93a6",
    accent: "#1e6fff",
    amber: "#ffc542",
    danger: "#ff5a5f",
    ok: "#2dd4a7",
    category: { ...CATEGORY },
    palette: ["#1e6fff", "#2dd4a7", "#ffc542", "#ff5a5f", "#8b5cf6", "#38bdf8"],
  },
  "spay-light": {
    bg: "#f4f6fa",
    surface: "#ffffff",
    border: "#d8dfec",
    text: "#1a2233",
    dim: "#66708a",
    accent: "#1e6fff",
    amber: "#d98e06",
    danger: "#e5484d",
    ok: "#0fa97f",
    category: { ...CATEGORY },
    palette: ["#1e6fff", "#0fa97f", "#d98e06", "#e5484d", "#7c3aed", "#0284c7"],
  },
  "spay-mint": {
    bg: "#0a1210",
    surface: "#131d1a",
    border: "#24352f",
    text: "#e4f2ec",
    dim: "#8fa69c",
    accent: "#2dd4a7",
    amber: "#ffc542",
    danger: "#ff5a5f",
    ok: "#2dd4a7",
    category: { ...CATEGORY },
    palette: ["#2dd4a7", "#5ce7c1", "#ffc542", "#ff5a5f", "#a3e635", "#22d3ee"],
  },
};

export function isThemeName(v: string | undefined | null): v is ThemeName {
  return !!v && (THEMES as readonly string[]).includes(v);
}
