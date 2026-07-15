/**
 * components/common/ConfidentialBanner.tsx
 * 역할: 기밀 화면(임률·단가 rate 등) 상단 경고 배너 — 열람 권한·유출 주의 고지
 * 연결: rate 화면(RateItem.isConfidential) / 후속: MANAGER 미만 접근 시 서버 가드와 병행
 * ✅할것: 시각적으로 명확한 위험색(--danger, .banner), 메시지는 props로 커스터마이즈
 * ⛔말것: 여기서 권한 판정 금지(서버 requireRole이 담당), 색 하드코딩 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성
 */
export default function ConfidentialBanner({
  message = "🔒 기밀 정보 — 임률·단가·인건비는 MANAGER 이상만 열람 가능하며 외부 유출을 금합니다.",
}: {
  message?: string;
}) {
  return <div className="banner">{message}</div>;
}
