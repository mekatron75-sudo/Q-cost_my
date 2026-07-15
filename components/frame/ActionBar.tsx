/**
 * components/frame/ActionBar.tsx
 * 역할: 화면 액션바(레이아웃 7규칙 ④) — 브레드크럼(제목+경로) + 우측 액션 슬롯(저장·Import·Export·피커)
 * 연결: 각 화면 page.tsx(app/(main) 하위)가 title·sub·children 지정 / 기획화면_qcost_v7 .actionbar
 * ✅할것: 콘텐츠 최상단 sticky 배치, 화면별 버튼/필터는 children으로 주입, help로 도움말 버튼
 * ⛔말것: 화면별 데이터/필터 로직을 여기 두지 말 것(children으로만), 색 하드코딩 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성
 */
import type { ReactNode } from "react";
import HelpButton from "@/components/common/HelpButton";

interface ActionBarProps {
  title: string;
  /** 브레드크럼 보조 경로 텍스트 (예: "입력 › cost · EDITOR") */
  sub?: string;
  /** 도움말 버튼 대상 화면 ID */
  help?: string;
  /** 우측 액션(버튼·피커) */
  children?: ReactNode;
}

export default function ActionBar({ title, sub, help, children }: ActionBarProps) {
  return (
    <div className="actionbar">
      <span className="crumb">
        {title}
        {sub ? <small>{sub}</small> : null}
      </span>
      <div className="ab-right">
        {children}
        {help ? <HelpButton screen={help} /> : null}
      </div>
    </div>
  );
}
