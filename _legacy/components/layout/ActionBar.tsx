/**
 * components/layout/ActionBar.tsx
 * 역할: 액션바(레이아웃 7규칙 ④) — 화면 제목 + [저장][Import][Export] + 화면별 필터(children) + 테마 선택
 * 연결: PUT /api/settings(테마 DB 저장, F6) / "kpi:theme-changed" 이벤트 → ChartCard 팔레트 재적용
 * ✅할것: 모든 화면 최상단에 이 컴포넌트 배치, 버튼은 핸들러 없으면 비활성 표시
 * ⛔말것: 테마 localStorage 저장 금지, 화면별 필터 로직 여기에 두지 말 것(children으로)
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { THEMES, THEME_LABELS, isThemeName, type ThemeName } from "@/lib/theme";

export const THEME_CHANGED_EVENT = "kpi:theme-changed";

interface ActionBarProps {
  title: string;
  onSave?: () => void;
  saveDisabled?: boolean;
  onImportClick?: () => void;
  /** 지정 시 Export 버튼이 이 URL로 다운로드 */
  exportHref?: string;
  children?: ReactNode; // 화면별 필터
}

export default function ActionBar({
  title,
  onSave,
  saveDisabled,
  onImportClick,
  exportHref,
  children,
}: ActionBarProps) {
  const [theme, setTheme] = useState<ThemeName>("blue");

  useEffect(() => {
    const t = document.documentElement.dataset.theme ?? "blue";
    if (isThemeName(t)) setTheme(t);
  }, []);

  async function changeTheme(next: string) {
    if (!isThemeName(next)) return;
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: next }));
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: next }),
      });
    } catch {
      /* 저장 실패 시에도 화면 테마는 유지(다음 로드에 DB값 적용) */
    }
  }

  return (
    <div className="card mb-3 flex flex-wrap items-center gap-2 px-3.5 py-2.5">
      <h1 className="mr-2 text-[15px] font-bold">{title}</h1>

      <button className="btn btn-primary" onClick={onSave} disabled={!onSave || saveDisabled}>
        💾 저장
      </button>
      <button className="btn" onClick={onImportClick} disabled={!onImportClick}>
        ⬆ Import
      </button>
      {exportHref ? (
        <a className="btn btn-export" href={exportHref} download>
          ⬇ Export
        </a>
      ) : (
        <button className="btn btn-export" disabled>
          ⬇ Export
        </button>
      )}

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {children}
        <select
          className="select"
          value={theme}
          onChange={(e) => changeTheme(e.target.value)}
          title="테마"
        >
          {THEMES.map((t) => (
            <option key={t} value={t}>
              {THEME_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
