/**
 * components/frame/ComingSoon.tsx
 * 역할: Phase 3 골격 화면 본문 — 해당 화면의 구현 Phase·최소 역할·주 API/테이블 안내 카드
 * 연결: 각 화면 page.tsx(app/(main) 하위) / 19_BuildPlan(Phase) · 13_ProjectMap(역할·API·테이블)
 * ✅할것: 빈 라우트가 프레임 안에서 전환됨을 확인하는 용도(DoD), 실제 데이터 렌더 금지
 * ⛔말것: 목업/하드코딩 집계값 표시 금지(안내 텍스트만)
 * 최근변경: 2026-07-15 Phase 3 최초 작성
 */
interface ComingSoonProps {
  screen: string;
  phase: string;
  role: string;
  api?: string;
  note?: string;
}

export default function ComingSoon({ screen, phase, role, api, note }: ComingSoonProps) {
  return (
    <div className="coming">
      <h2>이 화면은 {phase}에서 구현됩니다</h2>
      <p>화면 ID: <b>{screen}</b> · 라우트 <code>/{screen}</code></p>
      {api ? <p>주 API: <code>{api}</code></p> : null}
      {note ? <p>{note}</p> : null}
      <div className="meta">
        <span className="badge b-ok">{phase}</span>
        <span className="badge b-warn">최소 역할 {role}</span>
      </div>
    </div>
  );
}
