/**
 * types/next-auth.d.ts
 * 역할: NextAuth User/Session/JWT 타입 확장 — Credentials authorize가 실는 커스텀 필드(id·orgId·plantId·deptId·role) 타입 안전화
 * 연결: lib/auth.ts(authOptions 콜백) / lib/session.ts(Role)
 * ✅할것: 세션 노출 필드만 선언(비밀번호·해시 절대 미포함)
 * ⛔말것: 여기에 값·로직 추가 금지(타입 선언 전용)
 * 최근변경: 2026-07-16 Phase 11a 최초 작성
 */
import type { Role } from "@/lib/session";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    id: string;
    orgId: string;
    plantId: string | null;
    deptId: string | null;
    role: Role;
  }
  interface Session {
    user: {
      id: string;
      orgId: string;
      plantId: string | null;
      deptId: string | null;
      role: Role;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid: string;
    orgId: string;
    plantId: string | null;
    deptId: string | null;
    role: Role;
  }
}
