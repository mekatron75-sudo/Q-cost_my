/**
 * lib/ui/cat.ts — 분류(A/P/IF/EF) 표시 상수(라벨·색) — 클라이언트 공용, 순수 상수
 * 역할: 분석군·대시보드 차트/배지의 라벨·고정색(테마 무관). globals.css --cat-* 와 동일 색
 * 연결: components/analytics/* / components/dashboard/*
 * ✅할것: 색은 여기와 globals.css --cat-* 동기화. 순수 상수(로직 없음)
 * ⛔말것: 계산·집계 금지
 * 최근변경: 2026-07-15 Phase 9 최초 작성
 */
export const CATS = ["A", "P", "IF", "EF"] as const;
export type Cat = (typeof CATS)[number];
export const CAT_LABEL: Record<Cat, string> = { A: "평가(A)", P: "예방(P)", IF: "내부실패(IF)", EF: "외부실패(EF)" };
export const CAT_COLOR: Record<Cat, string> = { A: "#1E6FFF", P: "#2DD4A7", IF: "#FFC542", EF: "#FF5A5F" };
