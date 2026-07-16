/**
 * app/(auth)/change-password/page.tsx  — 비밀번호 변경 화면 (/change-password)
 * 역할: 로그인 사용자의 비밀번호 변경 진입점. 미로그인 시 /login. mustChangePassword 여부로 강제 문구 표시
 * 연결: components/auth/ChangePasswordForm / lib/auth(authOptions) / next-auth(getServerSession) / prisma(User.mustChangePassword)
 * ✅할것: 실제 세션 필수(없으면 /login), 강제변경 상태에서도 이 화면은 접근 가능(무한 리다이렉트 방지)
 * ⛔말것: 여기서 비밀번호 처리 금지(API가 담당), orgId 바디 신뢰 금지
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";

export default async function ChangePasswordPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { mustChangePassword: true, active: true },
  });
  if (!user || !user.active) redirect("/login");

  return <ChangePasswordForm forced={user.mustChangePassword} />;
}
