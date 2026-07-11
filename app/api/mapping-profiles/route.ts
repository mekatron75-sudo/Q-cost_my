/**
 * app/api/mapping-profiles/route.ts
 * 역할: GET(목록)·POST(저장, 동명 시 갱신) — 컬럼 매핑 프로필(API명세.md §9, F5)
 * 연결: MappingModal(프로필 저장/자동 제안) ← 이 API ← MappingProfile
 * ✅할것: upsert 키 (companyId, name) — 동일 이름 덮어쓰기
 * ⛔말것: mapping 구조 임의 변형 금지(ColumnMapping 형식 그대로 저장)
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { COMPANY_ID, apiError, internalError } from "@/lib/api";

export async function GET() {
  try {
    const profiles = await prisma.mappingProfile.findMany({
      where: { companyId: COMPANY_ID },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, mapping: true },
    });
    return NextResponse.json(profiles);
  } catch (e: unknown) {
    return internalError(e);
  }
}

const saveSchema = z.object({
  name: z.string().trim().min(1),
  mapping: z.record(
    z.string(),
    z.object({ target: z.string().min(1) })
  ),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = saveSchema.safeParse(await req.json());
    if (!parsed.success)
      return apiError("VALIDATION", "name·mapping 형식 오류");
    const { name, mapping } = parsed.data;

    const saved = await prisma.mappingProfile.upsert({
      where: { companyId_name: { companyId: COMPANY_ID, name } },
      update: { mapping },
      create: { companyId: COMPANY_ID, name, mapping },
    });
    return NextResponse.json({ id: saved.id, name: saved.name, mapping: saved.mapping });
  } catch (e: unknown) {
    return internalError(e);
  }
}
