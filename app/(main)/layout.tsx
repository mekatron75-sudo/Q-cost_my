/**
 * app/(main)/layout.tsx
 * 역할: 인증 후 화면군(13화면) 공통 프레임 — Topbar+Sidebar+본문 그리드. 고정세션에서 org·plants·role 조회해 상단바에 주입
 * 연결: lib/session.ts(getSession) · lib/prisma(org/plants) / components/frame(Topbar·Sidebar) / app/layout.tsx(테마 쿠키)
 * ✅할것: 모든 조회에 orgId 조건(테넌트 격리), DB 미기동/미시드 시 안전 폴백(프레임은 항상 렌더)
 * ✅할것: Phase 11에서 getSession()이 NextAuth로 교체돼도 이 파일은 시그니처 유지로 무수정
 * ⛔말것: 여기서 화면별 데이터 조회 금지(각 화면 page/API 담당), 세션 orgId를 바디에서 신뢰 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성 — AppFrame + 고정세션 상단바 주입
 */
import { cookies } from "next/headers";
import Topbar from "@/components/frame/Topbar";
import Sidebar from "@/components/frame/Sidebar";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { THEME_COOKIE, DEFAULT_THEME, isThemeName } from "@/lib/theme";

/** 고정세션 orgId로 조직명·공장 목록을 안전 조회(실패 시 폴백). */
async function loadTenant(orgId: string): Promise<{
  orgName: string;
  plants: { id: string; name: string }[];
}> {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        name: true,
        plants: { orderBy: { name: "asc" }, select: { id: true, name: true } },
      },
    });
    return { orgName: org?.name ?? "MEGC", plants: org?.plants ?? [] };
  } catch {
    // 마이그레이션/시드 전이나 DB 미기동 시에도 프레임은 렌더되도록 폴백
    return { orgName: "MEGC", plants: [] };
  }
}

export default async function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();
  const { orgName, plants } = await loadTenant(session.orgId);

  const cookieTheme = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isThemeName(cookieTheme) ? cookieTheme : DEFAULT_THEME;

  const roleLabel = `고정세션 · ${session.role}`;

  return (
    <div className="app-frame">
      <Topbar
        orgName={orgName}
        plants={plants}
        activePlantId={session.plantId}
        roleLabel={roleLabel}
        theme={theme}
      />
      <Sidebar />
      <main className="app-main">{children}</main>
    </div>
  );
}
