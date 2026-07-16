/**
 * app/api/auth/[...nextauth]/route.ts
 * 역할: NextAuth Credentials 엔드포인트(로그인·세션·로그아웃·CSRF) — App Router 핸들러
 * 연결: lib/auth.ts(authOptions) / API명세 §1 POST /api/auth/[...nextauth]
 * ✅할것: authOptions 단일 출처 사용. 세션 전략=JWT
 * ⛔말것: 여기에 인증 로직 인라인 금지(전부 lib/auth.ts). 시크릿 하드코딩 금지(env NEXTAUTH_SECRET)
 * 최근변경: 2026-07-16 Phase 11a 최초 작성
 */
import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
