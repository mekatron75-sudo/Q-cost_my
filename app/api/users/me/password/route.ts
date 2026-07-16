/**
 * app/api/users/me/password/route.ts  — 본인 비밀번호 변경 (로그인 사용자)
 * 역할: PATCH — 현재(임시) 비밀번호 bcrypt 검증 → 새 비밀번호 해시 저장 → mustChangePassword=false·passwordChangedAt 기록·AuditLog
 * 연결: lib/auth(verifyPassword·hashPassword·assertPasswordPolicy) / lib/zod/user(PasswordChange) / lib/db/tenant(audit)
 * ✅할것: 본인(session.userId)만. 현재 비밀번호 불일치 400. 응답·AuditLog·로그에 평문·해시 절대 미포함
 * ⛔말것: 타인 비밀번호 변경 금지, 계산·목업 금지, orgId 바디 신뢰 금지(세션에서만)
 * 최근변경: 2026-07-16 Phase 11b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { getSession } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { verifyPassword, hashPassword, assertPasswordPolicy } from "@/lib/auth";
import { PasswordChange } from "@/lib/zod/user";
import { prisma } from "@/lib/prisma";

export const PATCH = handle(async (req) => {
  const session = await getSession();
  // 본인 식별이 있어야 변경 가능(고정세션 폴백은 userId=null → 401)
  if (!session.userId) throw new UnauthorizedError("로그인이 필요합니다");

  const body = PasswordChange.parse(await req.json());
  assertPasswordPolicy(body.newPassword);

  const user = await prisma.user.findFirst({
    where: { id: session.userId, orgId: session.orgId },
    select: { id: true, password: true, active: true },
  });
  if (!user || !user.active) throw new UnauthorizedError("세션이 유효하지 않습니다");

  const currentOk = await verifyPassword(body.currentPassword, user.password);
  if (!currentOk) throw new ValidationError("현재 비밀번호가 올바르지 않습니다", { currentPassword: "불일치" });

  const nextHash = await hashPassword(body.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { password: nextHash, mustChangePassword: false, passwordChangedAt: new Date() },
    });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "UPDATE",
      table: "User",
      targetId: user.id,
      diff: { changed: ["password"] }, // 평문·해시는 절대 남기지 않음
    });
  });

  // 응답에도 비밀번호·해시 미포함
  return ok({ id: user.id, mustChangePassword: false });
});
