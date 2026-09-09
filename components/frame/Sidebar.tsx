/**
 * components/frame/Sidebar.tsx
 * 역할: 좌측 고정 사이드바(200px) — 19화면 6그룹(대시보드/입력/분석/리포트/마스터/운영), 현재 경로 active 표시
 * 연결: app/(main)/* 라우트(usePathname) / TREE 구조도(자동차 제조업 Q-COST 시스템, 6대 모듈)·13_ProjectMap §3
 * ✅할것: 메뉴 정의는 NAV 상수 단일 소스, 활성 경로 하이라이트, grep 친화 screen ID(data-s)
 * ⛔말것: 부문·건수 하드코딩 집계 금지(배지는 후속 meta API), 링크를 여기서 조건부 숨김 금지
 * 최근변경: 2026-09-05 미사용 메뉴 숨김 — paf-structure(고장구조 분석)·issue(이슈 관리) 링크 제거(사용자 요청, 화면/API/DB는 유지 —
 *           필요 시 이 두 줄만 복원하면 재노출 가능).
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
    group: "입력", // TREE ①데이터입력 — 품질비용 입력 흐름 + 그 흐름을 잠그는 월마감까지 한 그룹
    items: [
      { screen: "cost", label: "✏️ 품질비용 입력" },
      { screen: "sales", label: "💰 매출 입력" },
      { screen: "close", label: "🗓 월마감 처리" },
    ],
  },
  {
    group: "분석", // TREE ④대시보드/분석화면 (MAIN DASHBOARD 제외 — 위 '대시보드' 그룹에 고정)
    items: [
      { screen: "trend", label: "📈 월별 추이" },
      { screen: "dept", label: "🏢 부서별 분석" },
      { screen: "paf", label: "🧭 비용분류 분석(PAF)" },
    ],
  },
  {
    group: "리포트", // TREE ⑤리포트 — 월간 리포트 + 손실/과제 트래킹류를 한데 모음
    items: [
      { screen: "report", label: "📄 월간 리포트" },
      { screen: "task", label: "📋 과제 현황" },
    ],
  },
  {
    group: "마스터", // TREE ②기준정보관리
    items: [
      { screen: "code", label: "📚 Q-cost 체계" },
      { screen: "paf-structure-code", label: "🧩 PAF 구조분류 마스터" },
      { screen: "product-group", label: "🚗 제품군 마스터" },
      { screen: "partner", label: "🤝 협력사·고객사" },
      { screen: "rate", label: "🔒 임률·단가" },
      { screen: "target", label: "🎯 연간 목표" },
    ],
  },
  {
    group: "운영", // TREE ⑥운영/권한
    items: [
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
