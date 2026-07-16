/**
 * components/frame/Topbar.tsx
 * 역할: 상단 메뉴바(44px) — 로고, PlantPicker, 테마 전환, 도움말, 사용자 메뉴(이름·부서·역할·로그아웃)
 * 연결: app/(main)/layout.tsx(orgName·plants·activePlantId·user·theme 주입) / components/auth/UserMenu / lib/session.ts
 * ✅할것: 사용자·역할·공장은 props로만(서버 세션에서 주입), 인터랙션은 자식 클라이언트 컴포넌트가 담당
 * ⛔말것: 회사명·역할 하드코딩 금지, 여기서 DB 조회 금지
 * 최근변경: 2026-07-16 Phase 11b — roleLabel → 세션 사용자 메뉴(UserMenu·로그아웃)로 교체
 */
import PlantPicker from "@/components/common/PlantPicker";
import HelpButton from "@/components/common/HelpButton";
import ThemeSwitch from "@/components/frame/ThemeSwitch";
import UserMenu from "@/components/auth/UserMenu";
import type { ThemeName } from "@/lib/theme";

interface TopbarUser {
  name: string;
  role: string;
  deptName: string | null;
  authenticated: boolean;
}

interface TopbarProps {
  orgName: string;
  plants: { id: string; name: string }[];
  activePlantId: string | null;
  user: TopbarUser;
  theme: ThemeName;
}

export default function Topbar({
  orgName,
  plants,
  activePlantId,
  user,
  theme,
}: TopbarProps) {
  return (
    <header className="app-topbar">
      <span className="logo">◼ Q-cost 관리</span>
      <PlantPicker plants={plants} activeId={activePlantId} orgName={orgName} />
      <div className="ab-right">
        <HelpButton screen="home" />
        <ThemeSwitch initial={theme} />
        <UserMenu name={user.name} role={user.role} deptName={user.deptName} authenticated={user.authenticated} />
      </div>
    </header>
  );
}
