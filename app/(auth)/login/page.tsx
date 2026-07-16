/**
 * app/(auth)/login/page.tsx  — 로그인 화면 (/login)
 * 역할: 미인증 사용자 로그인 진입. 이미 로그인돼 있으면 /home으로 이동(최초변경 필요 시 (main)layout이 재리다이렉트)
 * 연결: components/auth/LoginForm / lib/auth(authOptions) / next-auth(getServerSession)
 * ✅할것: 세션 있으면 즉시 리다이렉트, 폼은 client 컴포넌트가 담당
 * ⛔말것: 여기서 비밀번호 처리·DB 사용자조회 금지(NextAuth가 담당)
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import LoginForm from "@/components/auth/LoginForm";

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.id) redirect("/home");
  return <LoginForm />;
}
