/**
 * components/layout/Sidebar.tsx
 * 역할: 좌측 고정 사이드바(220px) — 부문 메뉴+데이터 건수 배지(없으면 "대기"), 데이터/시스템 메뉴
 * 연결: GET /api/meta(departments[].count) / Import 완료 시 "kpi:data-changed" 이벤트로 배지 갱신
 * ✅할것: 부문 목록은 meta API로만 렌더(F7), isActive=false는 비활성+대기 배지
 * ⛔말것: 부문·건수 하드코딩 금지
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface DeptMeta {
  code: string;
  name: string;
  isActive: boolean;
  count: number;
}

/** Import·수정·삭제 후 이 이벤트를 dispatch하면 배지가 갱신된다 */
export const DATA_CHANGED_EVENT = "kpi:data-changed";

const SECTION = "px-4 pt-4 pb-1 text-[11px] font-bold tracking-wide dim";
const ITEM =
  "flex items-center justify-between gap-2 px-4 py-[7px] text-[12.5px] rounded-lg mx-2";

export default function Sidebar() {
  const pathname = usePathname();
  const [depts, setDepts] = useState<DeptMeta[] | null>(null);

  const load = useCallback(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => setDepts(d.departments ?? []))
      .catch(() => setDepts([]));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED_EVENT, load);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, load);
  }, [load]);

  const active = (href: string) =>
    pathname === href
      ? { background: "color-mix(in srgb, var(--blue) 14%, transparent)", color: "var(--blue)", fontWeight: 600 }
      : undefined;

  return (
    <aside className="app-sidebar py-2">
      <div className={SECTION}>전사 현황</div>
      <Link href="/overview" className={ITEM} style={active("/overview")}>
        <span>종합 대시보드</span>
      </Link>

      <div className={SECTION}>부문별</div>
      {depts === null ? (
        // 로딩 placeholder: 7개 부문 자리 유지(화면 예측성)
        Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className={ITEM}>
            <span className="skeleton h-[14px] w-20" />
            <span className="skeleton h-[14px] w-8" />
          </div>
        ))
      ) : (
        depts.map((d) =>
          d.isActive ? (
            <Link key={d.code} href="/" className={ITEM} style={active("/")}>
              <span>{d.name}</span>
              <span className="badge badge-active">
                {d.count.toLocaleString()}
              </span>
            </Link>
          ) : (
            <div key={d.code} className={`${ITEM} cursor-not-allowed opacity-60`}>
              <span className="dim">{d.name}</span>
              <span className="badge badge-wait">대기</span>
            </div>
          )
        )
      )}

      <div className={SECTION}>데이터</div>
      <Link href="/records" className={ITEM} style={active("/records")}>
        <span>데이터 관리</span>
      </Link>
      <a href="/api/export" className={ITEM} download>
        <span>Export (.xlsx)</span>
      </a>

      <div className={SECTION}>시스템</div>
      <Link href="/settings" className={ITEM} style={active("/settings")}>
        <span>설정</span>
      </Link>
    </aside>
  );
}
