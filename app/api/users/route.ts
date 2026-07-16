/**
 * app/api/users/route.ts  — 사용자 목록·생성 (ADMIN)
 * 역할: GET(orgId 사용자 목록 — 비밀번호 제외) · POST(사용자 생성 + 서버 생성 임시 비밀번호 1회 반환)
 * 연결: components/ops/UserScreen / lib/auth(generateTempPassword·hashPassword) / lib/zod/user(UserCreate) / lib/db/tenant(audit)
 * ✅할것: 조회·생성 orgId 조건, password는 응답에서 절대 제외, dept 이름 포함, 임시비번은 응답 1회만·해시만 저장
 * ⛔말것: 임시비밀번호·해시를 DB 로그·AuditLog diff에 저장 금지, 이메일 중복 409, mustChangePassword=true 생성
 * 최근변경: 2026-07-16 Phase 11b — POST(사용자 생성·임시비밀번호) 추가
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { assertDeptInOrg, audit } from "@/lib/db/tenant";
import { generateTempPassword, hashPassword } from "@/lib/auth";
import { UserCreate } from "@/lib/zod/user";
import { prisma } from "@/lib/prisma";

const USER_PUBLIC = {
  id: true, email: true, name: true, role: true, active: true,
  deptId: true, dept: { select: { name: true } }, createdAt: true,
} as const;

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const rows = await prisma.user.findMany({
    where: { orgId: session.orgId },
    select: USER_PUBLIC,
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  const users = rows.map((u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, active: u.active,
    deptId: u.deptId, deptName: u.dept?.name ?? null, createdAt: u.createdAt.toISOString(),
  }));
  return ok({ users, count: users.length });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");

  const body = UserCreate.parse(await req.json());
  if (body.deptId) await assertDeptInOrg(session.orgId, body.deptId);

  // 이메일 전역 unique — 중복 사전 차단(409)
  const dup = await prisma.user.findUnique({ where: { email: body.email }, select: { id: true } });
  if (dup) throw new ConflictError("이미 사용 중인 이메일입니다");

  // 서버가 임시 비밀번호 생성 → 해시만 저장. 평문은 이 응답에서 1회만 노출.
  const tempPassword = generateTempPassword();
  const hash = await hashPassword(tempPassword);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.user.create({
      data: {
        orgId: session.orgId,
        email: body.email,
        name: body.name,
        password: hash,
        role: body.role,
        deptId: body.deptId ?? null,
        active: true,
        mustChangePassword: true,
      },
      select: USER_PUBLIC,
    });
    await audit(tx, {
      orgId: session.orgId,
      userId: session.userId,
      action: "CREATE",
      table: "User",
      targetId: row.id,
      diff: { role: body.role, email: body.email, mustChangePassword: true }, // 비밀번호·해시 미포함
    });
    return row;
  });

  return ok(
    {
      user: {
        id: created.id, email: created.email, name: created.name, role: created.role,
        active: created.active, deptId: created.deptId, deptName: created.dept?.name ?? null,
        createdAt: created.createdAt.toISOString(), mustChangePassword: true,
      },
      // ⚠ 임시 비밀번호는 이 응답에서 1회만 제공 — 재조회 불가(DB·로그·감사에 없음).
      tempPassword,
    },
    201,
  );
});
