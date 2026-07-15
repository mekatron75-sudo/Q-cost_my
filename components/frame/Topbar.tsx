/**
 * components/frame/Topbar.tsx
 * 역할: 상단 메뉴바(44px) — 로고, PlantPicker, 테마 전환, 도움말, 고정세션 사용자·역할 표시
 * 연결: app/(main)/layout.tsx(orgName·plants·activePlantId·roleLabel·theme 주입) / lib/session.ts
 * ✅할것: 사용자·역할·공장은 props로만(서버 세션에서 주입), 인터랙션은 자식 클라이언트 컴포넌트가 담당
 * ⛔말것: 회사명·역할 하드코딩 금지, 여기서 DB 조회 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성 — 레거시 "KPI Board" → "Q-cost 관리" 교체
 */
import PlantPicker from "@/components/common/PlantPicker";
import HelpButton from "@/components/common/HelpButton";
import ThemeSwitch from "@/components/frame/ThemeSwitch";
import type { ThemeName } from "@/lib/theme";

interface TopbarProps {
  orgName: string;
  plants: { id: string; name: string }[];
  activePlantId: string | null;
  roleLabel: string;
  theme: ThemeName;
}

export default function Topbar({
  orgName,
  plants,
  activePlantId,
  roleLabel,
  theme,
}: TopbarProps) {
  return (
    <header className="app-topbar">
      <span className="logo">◼ Q-cost 관리</span>
      <PlantPicker plants={plants} activeId={activePlantId} orgName={orgName} />
      <div className="ab-right">
        <HelpButton screen="home" />
        <ThemeSwitch initial={theme} />
        <span className="dim" style={{ fontSize: 12 }}>
          {roleLabel}
        </span>
      </div>
    </header>
  );
}
