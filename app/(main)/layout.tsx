/**
 * app/(main)/layout.tsx
 * 역할: 인증 후 화면군(13화면) 공통 프레임 — Topbar+Sidebar+본문. 화면 접근 보호(미로그인→/login)·최초변경 강제(→/change-password)
 * 연결: next-auth(getServerSession)·lib/auth(authOptions)·lib/session(getSession) / lib/prisma / components/frame(Topbar·Sidebar)
 * ✅할것: 실세션이면 DB 사용자(active·mustChangePassword·부서) 확인, 미로그인+production은 /login, 개발은 고정세션 폴백(무중단)
 * ✅할것: 모든 조회 orgId 조건. Topbar에 세션 실데이터(이름·부서·역할) 주입
 * ⛔말것: 여기서 화면별 데이터 조회 금지, 세션 orgId를 바디에서 신뢰 금지. 31개 API 전면 강제·debug헤더 제거는 11c
 * 최근변경: 2026-07-16 Phase 11b — 화면 접근 보호·최초변경 리다이렉트·상단바 실세션 표시
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import Topbar from "@/components/frame/Topbar";
import Sidebar from "@/components/frame/Sidebar";
import { authOptions } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { THEME_COOKIE, DEFAULT_THEME, isThemeName } from "@/lib/theme";

/** orgId로 조직명·공장 목록을 안전 조회(실패 시 폴백). */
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
    return { orgName: "MEGC", plants: [] };
  }
}

interface TopbarUser {
  name: string;
  role: string;
  deptName: string | null;
  authenticated: boolean;
}

function Frame({
  orgName, plants, activePlantId, user, theme, children,
}: {
  orgName: string;
  plants: { id: string; name: string }[];
  activePlantId: string | null;
  user: TopbarUser;
  theme: ReturnType<typeof pickTheme>;
  children: React.ReactNode;
}) {
  return (
    <div className="app-frame">
      <Topbar orgName={orgName} plants={plants} activePlantId={activePlantId} user={user} theme={theme} />
      <Sidebar />
      <main className="app-main">{children}</main>
    </div>
  );
}

function pickTheme(cookieTheme: string | undefined) {
  return isThemeName(cookieTheme) ? cookieTheme : DEFAULT_THEME;
}

export default async function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const theme = pickTheme((await cookies()).get(THEME_COOKIE)?.value);
  const authed = await getServerSession(authOptions);

  // 1) 실제 로그인 세션 — DB에서 현재 사용자 확인(비활성 차단·최초변경 강제·실데이터 표시)
  if (authed?.user?.id) {
    const dbUser = await prisma.user.findUnique({
      where: { id: authed.user.id },
      select: { name: true, role: true, active: true, mustChangePassword: true, orgId: true, dept: { select: { name: true } } },
    });
    if (!dbUser || !dbUser.active) redirect("/login");
    if (dbUser.mustChangePassword) redirect("/change-password");

    const { orgName, plants } = await loadTenant(dbUser.orgId);
    return (
      <Frame
        orgName={orgName}
        plants={plants}
        activePlantId={plants[0]?.id ?? null}
        user={{ name: dbUser.name, role: dbUser.role, deptName: dbUser.dept?.name ?? null, authenticated: true }}
        theme={theme}
      >
        {children}
      </Frame>
    );
  }

  // 2) 미로그인 + production → 화면 접근 차단
  if (process.env.NODE_ENV === "production") redirect("/login");

  // 3) 미로그인 + 개발/테스트 → 고정세션 폴백(기존 무중단). Phase 11c에서 제거.
  const session = await getSession();
  const { orgName, plants } = await loadTenant(session.orgId);
  return (
    <Frame
      orgName={orgName}
      plants={plants}
      activePlantId={session.plantId}
      user={{ name: "고정세션", role: session.role, deptName: null, authenticated: false }}
      theme={theme}
    >
      {children}
    </Frame>
  );
}
