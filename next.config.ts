/**
 * next.config.ts
 * 역할: Next.js 전역 설정 (App Router, 서버 외부 패키지)
 * 연결: 전체 앱 빌드/런타임
 * ✅할것: 최소 설정 유지
 * ⛔말것: 실험 플래그 남발 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client"],
};

export default nextConfig;
