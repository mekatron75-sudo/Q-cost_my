/**
 * __tests__/global-setup.ts
 * 역할: 테스트 전용 DB(kpi_board_test) 스키마 동기화 — 개발 DB(kpi_board) 오염 방지
 * 연결: vitest.config.ts globalSetup / test.env의 DATABASE_URL과 동일해야 함
 * ✅할것: prisma db push로 스키마만 반영(테스트 데이터는 각 테스트가 준비·정리)
 * ⛔말것: 개발 DB URL로 실행 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { execSync } from "node:child_process";

const TEST_DATABASE_URL =
  "postgresql://postgres:postgres@localhost:5432/kpi_board_test?schema=public";

export default function setup() {
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "inherit",
  });
}
