/**
 * app/api/users/route.ts  — 사용자 목록 (ADMIN)
 * 역할: GET(ADMIN, orgId 사용자 목록 — 비밀번호 제외). 생성(POST)은 Phase 11(인증·초대) 이전 미구현
 * 연결: components/ops/UserScreen / DB구성 User(orgId, deptId?) / API명세 §1
 * ✅할것: 조회 orgId 조건, password는 응답에서 절대 제외, dept 이름 포함
 * ⛔말것: 비밀번호·이메일 노출 최소(password select 금지), 사용자 생성 금지(Phase 11)
 * 최근변경: 2026-07-16 Phase 10b 최초 작성(GET only)
 */
import { handle, ok } from "@/lib/http";
import { getSession, requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const rows = await prisma.user.findMany({
    where: { orgId: session.orgId },
    select: {
      id: true, email: true, name: true, role: true, active: true,
      deptId: true, dept: { select: { name: true } }, createdAt: true,
    },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  const users = rows.map((u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, active: u.active,
    deptId: u.deptId, deptName: u.dept?.name ?? null, createdAt: u.createdAt.toISOString(),
  }));
  return ok({ users, count: users.length });
});
