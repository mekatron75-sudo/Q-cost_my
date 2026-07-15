/**
 * components/frame/Sidebar.tsx
 * 역할: 좌측 고정 사이드바(200px) — 13화면 5그룹(대시보드/입력/분석/마스터/운영), 현재 경로 active 표시
 * 연결: app/(main)/* 라우트(usePathname) / 13_ProjectMap §3 사이드바 그룹·기획화면_qcost_v7 사이드바
 * ✅할것: 메뉴 정의는 NAV 상수 단일 소스, 활성 경로 하이라이트, grep 친화 screen ID(data-s)
 * ⛔말것: 부문·건수 하드코딩 집계 금지(배지는 후속 meta API), 링크를 여기서 조건부 숨김 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성 — 레거시(부문별 영업·매출) → Q-cost 13화면 교체
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavItem {
  screen: string;
  label: string;
}
interface NavGroup {
  group: string;
  items: NavItem[];
}

const NAV: NavGroup[] = [
  { group: "대시보드", items: [{ screen: "home", label: "📊 대시보드" }] },
  {
    group: "입력",
    items: [
      { screen: "cost", label: "✏️ 품질비용 입력" },
      { screen: "sales", label: "💰 매출 입력" },
    ],
  },
  {
    group: "분석",
    items: [
      { screen: "trend", label: "📈 월별 추이" },
      { screen: "dept", label: "🏢 부서별 분석" },
      { screen: "paf", label: "🧭 PAF 구조 분석" },
      { screen: "report", label: "📄 월간 리포트" },
    ],
  },
  {
    group: "마스터",
    items: [
      { screen: "code", label: "📚 Q-cost 체계" },
      { screen: "rate", label: "🔒 임률·단가" },
      { screen: "target", label: "🎯 연간 목표" },
    ],
  },
  {
    group: "운영",
    items: [
      { screen: "close", label: "🗓 월마감" },
      { screen: "org", label: "🏭 조직 관리" },
      { screen: "user", label: "👥 사용자·권한" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <nav className="app-sidebar" aria-label="주 메뉴">
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="side-group">{g.group}</div>
          {g.items.map((it) => {
            const href = `/${it.screen}`;
            const active = pathname === href;
            return (
              <Link
                key={it.screen}
                href={href}
                data-s={it.screen}
                className={`side-item${active ? " active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {it.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
