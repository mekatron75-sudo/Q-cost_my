/**
 * vitest.config.ts
 * 역할: Vitest 테스트 설정 (@ 경로 별칭, node 환경)
 * 연결: __tests__/*.test.ts
 * ✅할것: 통합 테스트는 DATABASE_URL 필요(.env 로드)
 * ⛔말것: 테스트에서 목업 집계값 하드코딩 금지(실측치 상수는 검증 기준이므로 허용)
 * 최근변경: 2026-07-11 최초 작성
 */
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    // 통합 테스트는 kpi_board_test DB 공유 → 파일 간 직렬 실행
    fileParallelism: false,
    globalSetup: "./__tests__/global-setup.ts",
    env: {
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/kpi_board_test?schema=public",
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname) },
  },
});
