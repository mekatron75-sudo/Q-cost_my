/**
 * app/api/rates/lookup/route.ts  — cost 화면 임률 자동채움 (EDITOR 허용, 값만)
 * 역할: kind=tech(S6)|mgmt(S7) 임률 단일 값 반환. 목록·전체 기밀 노출 없이 입력 편의만 제공(API명세 §4 각주)
 * 연결: DB구성 RateItem(S6/S7) / lib/session(requireRole EDITOR) / cost 입력 화면(Phase 8)
 * ✅할것: EDITOR 이상 허용하되 S6/S7 단일 값만, 그 외 code 조회 불가
 * ⛔말것: 전체 목록·기타 code 반환 금지(기밀), VIEWER 접근 금지
 * 최근변경: 2026-07-15 Phase 5b 최초 작성
 */
import { handle, ok } from "@/lib/http";
import { ValidationError, NotFoundError } from "@/lib/errors";
import { getSession, requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const KIND_CODE: Record<string, string> = { tech: "S6", mgmt: "S7" };

export const GET = handle(async (req) => {
  const session = await getSession();
  requireRole(session, "EDITOR");
  const url = new URL(req.url);
  const plantId = url.searchParams.get("plantId") ?? session.plantId;
  if (!plantId) throw new ValidationError("plantId가 필요합니다");
  const kind = url.searchParams.get("kind") ?? "";
  const code = KIND_CODE[kind];
  if (!code) throw new ValidationError("kind는 tech 또는 mgmt여야 합니다");

  const row = await prisma.rateItem.findFirst({
    where: { orgId: session.orgId, plantId, code },
    select: { value: true },
  });
  if (!row) throw new NotFoundError(`임률(${code})이 등록되지 않았습니다`);
  return ok({ kind, code, value: row.value === null ? null : Number(row.value) });
});
