/**
 * vitest.config.ts
 * 역할: Vitest 설정 (@ 경로 별칭, node 환경). Phase 2 순수 계산·파서 테스트용.
 * 연결: tests/*.test.ts (계산: formulas / 파서: excel-v7)
 * ✅할것: _legacy 제외. 실측치 상수는 검증 기준이므로 테스트에 명시 허용(목업 집계값 하드코딩과 구분)
 * ⛔말것: 계산 로직을 테스트에 복제 금지(엔진 함수를 호출해 검증)
 * 최근변경: 2026-07-15 Phase 2 — 레거시 global-setup/kpi_board_test 제거, _legacy 제외. (DB 통합 셋업은 Phase 4에서 추가)
 */
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    exclude: ["**/node_modules/**", "**/dist/**", "_legacy/**"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname) },
  },
});
