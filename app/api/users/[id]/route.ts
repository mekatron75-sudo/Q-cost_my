/**
 * app/api/users/[id]/route.ts  — 사용자 수정 (ADMIN) — 역할·부서·활성만
 * 역할: PATCH(role·deptId·active만 변경). 비밀번호·이메일·이름·생성은 다루지 않음(Phase 11)
 * 연결: lib/zod/user / lib/db/tenant(assertDeptInOrg·audit) / DB구성 User
 * ✅할것: 대상은 orgId+id로만(타 테넌트 404), deptId 지정 시 orgId 소속 검증, 쓰기 ADMIN+AuditLog, 응답서 password 제외
 * ⛔말것: password/email/name 변경 금지, orgId 바디 신뢰 금지, 사용자 생성 금지
 * 최근변경: 2026-07-16 Phase 10b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { UserPatch } from "@/lib/zod/user";

const USER_SELECT = {
  id: true, email: true, name: true, role: true, active: true,
  deptId: true, dept: { select: { name: true } },
} as const;

export const PATCH = handle(async (req, ctx) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const { id } = await ctx.params;

  const target = await prisma.user.findFirst({ where: { id, orgId: session.orgId }, select: { id: true } });
  if (!target) throw new NotFoundError("사용자를 찾을 수 없습니다");

  const body = UserPatch.parse(await req.json());
  if (body.deptId) await assertDeptInOrg(session.orgId, body.deptId);

  const data: { role?: "ADMIN" | "MANAGER" | "EDITOR" | "VIEWER"; deptId?: string | null; active?: boolean } = {};
  if (body.role !== undefined) data.role = body.role;
  if (body.deptId !== undefined) data.deptId = body.deptId;
  if (body.active !== undefined) data.active = body.active;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.user.update({ where: { id }, data, select: USER_SELECT });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "UPDATE",
      table: "User", targetId: id, diff: { changed: Object.keys(data) },
    });
    return row;
  });

  return ok({
    id: updated.id, email: updated.email, name: updated.name, role: updated.role,
    active: updated.active, deptId: updated.deptId, deptName: updated.dept?.name ?? null,
  });
});
