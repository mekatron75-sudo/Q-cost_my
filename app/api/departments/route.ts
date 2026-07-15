/**
 * app/api/departments/route.ts  — 부서 목록·생성(입력 화면 드롭다운 + org 화면)
 * 역할: GET 조회(VIEWER) — cost 입력의 부서 선택·집계 라벨 / POST 생성(ADMIN, 이름 중복 409)
 * 연결: components/cost(부서 select)·components/ops/OrgScreen / lib/zod/department / DB구성 Department(@@unique orgId,name) / API명세 §1
 * ✅할것: 조회 orgId 조건·sortNo 정렬, 생성 ADMIN + 중복 409 + AuditLog. GET 응답 형식(unchanged) 유지
 * ⛔말것: orgId 바디 신뢰 금지, 기존 GET 계약(회귀) 변경 금지
 * 최근변경: 2026-07-16 Phase 10b — POST 추가(GET 불변)
 */
import { handle, ok } from "@/lib/http";
import { ConflictError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { audit } from "@/lib/db/tenant";
import { prisma } from "@/lib/prisma";
import { DeptCreate } from "@/lib/zod/department";

export const GET = handle(async () => {
  const session = await getSession();
  requireRole(session, "VIEWER");
  const rows = await prisma.department.findMany({
    where: { orgId: session.orgId },
    select: { id: true, name: true, sortNo: true },
    orderBy: { sortNo: "asc" },
  });
  return ok({ departments: rows });
});

export const POST = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "ADMIN");
  const body = DeptCreate.parse(await req.json());

  const dup = await prisma.department.findFirst({
    where: { orgId: session.orgId, name: body.name },
    select: { id: true },
  });
  if (dup) throw new ConflictError(`이미 존재하는 부서명입니다: ${body.name}`);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.department.create({
      data: { orgId: session.orgId, name: body.name, sortNo: body.sortNo ?? 0 },
      select: { id: true, name: true, sortNo: true },
    });
    await audit(tx, {
      orgId: session.orgId, userId: session.userId, action: "CREATE",
      table: "Department", targetId: row.id, diff: { name: body.name },
    });
    return row;
  });
  return ok(created, 201);
});
