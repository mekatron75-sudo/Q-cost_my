/**
 * app/(main)/product-group/page.tsx  — 화면 product-group(제품군 마스터)
 * 역할: 세션 role을 조회해 제품군 CRUD 그리드(ProductGroupScreen, client)에 주입. 조회 VIEWER / 쓰기 ADMIN
 * 연결: lib/session(role) / components/master/ProductGroupScreen
 * ✅할것: 얇은 서버 래퍼(role 주입), 목업·계산 재구현 금지
 * 최근변경: 2026-08-24 대시보드 확장 Phase A 최초 작성
 */
import { getSession } from "@/lib/session";
import ProductGroupScreen from "@/components/master/ProductGroupScreen";

export default async function ProductGroupPage() {
  const session = await getSession();
  return <ProductGroupScreen role={session.role} />;
}
