/**
 * lib/prisma.ts
 * 역할: PrismaClient 싱글턴 (dev 핫리로드 시 커넥션 누수 방지)
 * 연결: 모든 /api 라우트, lib/agg.ts
 * ✅할것: DB 접근은 반드시 이 인스턴스 경유
 * ⛔말것: 라우트에서 new PrismaClient() 직접 생성 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
