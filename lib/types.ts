/**
 * lib/types.ts
 * 역할: 클라이언트 공유 DTO 타입 — API 응답 형태(서버 모듈 import 없이 타입만)
 * 연결: 화면 컴포넌트 전반 ← /api/records·/api/dashboard 응답
 * ✅할것: 서버 직렬화(serializeRecord) 결과와 형태 일치 유지
 * ⛔말것: 이 파일에서 prisma 등 서버 모듈 import 금지(클라 번들 오염)
 * 최근변경: 2026-07-11 최초 작성
 */

/** GET /api/records rows[] 항목 (serializeRecord 결과) */
export interface SalesRecordDto extends Record<string, unknown> {
  id: number;
  companyId: number;
  orderId: string;
  orderDate: string; // YYYY-MM-DD
  region: string;
  country: string;
  category: string;
  productName: string;
  channel: string;
  customerType: string;
  salesRep: string;
  quantity: number;
  unitPrice: number;
  discountRate: number;
  revenue: number;
  cogs: number;
  profit: number;
  extraFields: Record<string, unknown> | null;
  importLogId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecordsResponse {
  rows: SalesRecordDto[];
  total: number;
  page: number;
  pages: number;
  extraKeys: string[];
}

export interface MetaResponse {
  years: number[];
  regions: string[];
  categories: string[];
  departments: { code: string; name: string; isActive: boolean; count: number }[];
}

/** POST /api/import 응답 */
export interface ImportResultDto {
  logId: number;
  totalRows: number;
  inserted: number;
  updated: number;
  failed: number;
  failDetail: { row: number; reason: string }[];
}
