/**
 * app/api/departments/route.ts  — 부서 목록(입력 화면 드롭다운용)
 * 역할: GET 조회(VIEWER) — cost 입력의 부서 선택·집계 라벨. 생성/수정은 Phase 10(org 화면)에서 추가
 * 연결: components/cost(부서 select) / DB구성 Department / API명세 §1
 * ✅할것: 조회 orgId 조건, sortNo 정렬
 * ⛔말것: orgId 바디 신뢰 금지
 * 최근변경: 2026-07-15 Phase 8 최초 작성(GET only)
 */
import { handle, ok } from "@/lib/http";
import { getSession, requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";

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
