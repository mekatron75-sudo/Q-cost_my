/**
 * components/common/HelpButton.tsx
 * 역할: 화면별 도움말 버튼(❓) — 클릭 시 help/{screen}.md 로드 예정. Phase 3는 골격(툴팁 안내)
 * 연결: 각 화면 ActionBar(screen prop) / 후속: docs/help/{screen}.md fetch → 모달
 * ✅할것: screen ID로 어떤 도움말인지 식별(grep 친화), 접근성 aria-label
 * ⛔말것: 도움말 본문 하드코딩 금지(후속에 md 로드), localStorage 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성(골격 — 도움말 로드는 후속 Phase)
 */
"use client";

export default function HelpButton({ screen }: { screen: string }) {
  return (
    <button
      className="btn"
      title={`도움말: ${screen} 화면 (준비 중)`}
      aria-label={`${screen} 화면 도움말`}
      onClick={() =>
        alert(`도움말(${screen})은 후속 Phase에서 docs/help/${screen}.md로 제공됩니다.`)
      }
    >
      ❓
    </button>
  );
}
