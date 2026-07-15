/**
 * components/layout/Topbar.tsx
 * 역할: 상단 메뉴바(52px) — 로고 "KPI Board", 상단 탭(성과 대시보드/리포트/도움말), 회사명
 * 연결: app/layout.tsx(회사명 props ← Setting) / 화면정의서 공통 컴포넌트
 * ✅할것: 리포트·도움말은 1차 비활성(대기) 표시
 * ⛔말것: 회사명 하드코딩 금지(props로만)
 * 최근변경: 2026-07-11 최초 작성
 */
import Link from "next/link";

export default function Topbar({ companyName }: { companyName: string }) {
  return (
    <header className="app-topbar flex items-center gap-6 px-4">
      <Link href="/" className="flex items-center gap-2 font-bold text-[15px]">
        <span
          className="inline-block h-5 w-5 rounded-md"
          style={{ background: "var(--blue)" }}
        />
        KPI Board
      </Link>
      <nav className="flex items-center gap-1 text-[12.5px]">
        <Link
          href="/"
          className="rounded-lg px-3 py-1.5 font-semibold"
          style={{ background: "color-mix(in srgb, var(--blue) 14%, transparent)", color: "var(--blue)" }}
        >
          성과 대시보드
        </Link>
        <span className="dim cursor-not-allowed rounded-lg px-3 py-1.5" title="2차 예정">
          리포트
        </span>
        <span className="dim cursor-not-allowed rounded-lg px-3 py-1.5" title="2차 예정">
          도움말
        </span>
      </nav>
      <div className="dim ml-auto text-[12.5px] font-semibold">{companyName}</div>
    </header>
  );
}
