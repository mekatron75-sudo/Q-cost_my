/**
 * app/api/settings/route.ts
 * 역할: GET·PUT /api/settings — 테마·회사 표시명(API명세.md §9). 테마는 DB 저장(localStorage 금지)
 * 연결: layout.tsx(SSR 테마)·ActionBar(테마 선택)·화면5 ← 이 API ← Setting
 * ✅할것: theme 값은 lib/theme.ts 3종만 허용
 * ⛔말것: 설정을 쿠키·localStorage에 저장 금지
 * 최근변경: 2026-07-11 최초 작성
 */
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isThemeName } from "@/lib/theme";
import { COMPANY_ID, apiError, internalError } from "@/lib/api";

const DEFAULTS: Record<string, string> = {
  theme: "blue",
  companyDisplayName: "(주)데모전자",
};

export async function GET() {
  try {
    const settings = await prisma.setting.findMany({
      where: { companyId: COMPANY_ID },
    });
    const out = { ...DEFAULTS };
    for (const s of settings) out[s.key] = s.value;
    return NextResponse.json(out);
  } catch (e: unknown) {
    return internalError(e);
  }
}

const putSchema = z.object({
  theme: z.string().optional(),
  companyDisplayName: z.string().trim().min(1).optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const parsed = putSchema.safeParse(await req.json());
    if (!parsed.success) return apiError("VALIDATION", "설정 형식 오류");
    const b = parsed.data;

    if (b.theme !== undefined && !isThemeName(b.theme))
      return apiError("VALIDATION", "지원하지 않는 테마입니다.");

    const entries = Object.entries(b).filter(([, v]) => v !== undefined) as [
      string,
      string,
    ][];
    if (entries.length === 0) return apiError("VALIDATION", "변경할 설정이 없습니다.");

    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.setting.upsert({
          where: { companyId_key: { companyId: COMPANY_ID, key } },
          update: { value },
          create: { companyId: COMPANY_ID, key, value },
        })
      )
    );
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return internalError(e);
  }
}
