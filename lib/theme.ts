/**
 * lib/theme.ts
 * 역할: 테마 3종 정의 SSoT — 디자인규칙.md 표와 동일. 차트 팔레트 포함
 * 연결: styles/globals.css(CSS 변수와 값 일치 유지), ChartCard(차트 팔레트), ActionBar(테마 선택)
 * ✅할것: 색 변경 시 globals.css와 이 파일 동시 갱신
 * ⛔말것: 컴포넌트에 HEX 직접 사용 금지(CSS 변수 또는 이 팔레트만)
 * 최근변경: 2026-07-11 최초 작성
 */

export const THEMES = ["blue", "emerald", "light"] as const;
export type ThemeName = (typeof THEMES)[number];

export const THEME_LABELS: Record<ThemeName, string> = {
  blue: "삼성페이 블루",
  emerald: "에메랄드 나이트",
  light: "클래식 라이트",
};

interface ThemeColors {
  bg: string;
  card: string;
  line: string;
  text: string;
  dim: string;
  blue: string; // 포인트1·메인
  green: string; // 포인트2·보조
  red: string; // 경고/하락
  /** 차트 시리즈 팔레트 (도넛·막대 다색) */
  palette: string[];
}

export const THEME_COLORS: Record<ThemeName, ThemeColors> = {
  blue: {
    bg: "#0B0E14",
    card: "#161B26",
    line: "#232A38",
    text: "#E6EAF2",
    dim: "#8A93A6",
    blue: "#1E6FFF",
    green: "#2DD4A7",
    red: "#FF5A5F",
    palette: ["#1E6FFF", "#2DD4A7", "#8B5CF6", "#F59E0B", "#EC4899", "#38BDF8"],
  },
  emerald: {
    bg: "#07120E",
    card: "#0F1D18",
    line: "#1E332B",
    text: "#E4F2EC",
    dim: "#7FA396",
    blue: "#10B981",
    green: "#FFB454",
    red: "#F87171",
    palette: ["#10B981", "#FFB454", "#34D399", "#A3E635", "#22D3EE", "#FB923C"],
  },
  light: {
    bg: "#F3F5F9",
    card: "#FFFFFF",
    line: "#DCE1EA",
    text: "#1B2430",
    dim: "#66707F",
    blue: "#1E6FFF",
    green: "#0FA97F",
    red: "#E5484D",
    palette: ["#1E6FFF", "#0FA97F", "#7C3AED", "#D97706", "#DB2777", "#0284C7"],
  },
};

export function isThemeName(v: string): v is ThemeName {
  return (THEMES as readonly string[]).includes(v);
}
