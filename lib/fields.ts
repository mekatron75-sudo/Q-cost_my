/**
 * lib/fields.ts
 * 역할: 표준 15필드 정의 SSoT — 필드 키·한글 컬럼명·필수 필드·매핑 타깃 타입
 * 연결: lib/excel.ts(자동매핑·Export 헤더), MappingModal, /api/import, /api/export
 * ✅할것: 필드 추가/변경 시 이 파일만 수정(전 모듈이 여기서 import)
 * ⛔말것: 다른 파일에 한글 컬럼명·필드 목록 중복 정의 금지
 * 최근변경: 2026-07-11 최초 작성
 */

/** 표준 15필드 (SalesRecord 정식 컬럼, 순서 = 엑셀 Export 컬럼 순서) */
export const STANDARD_FIELDS = [
  "orderId",
  "orderDate",
  "region",
  "country",
  "category",
  "productName",
  "channel",
  "customerType",
  "salesRep",
  "quantity",
  "unitPrice",
  "discountRate",
  "revenue",
  "cogs",
  "profit",
] as const;

export type StandardField = (typeof STANDARD_FIELDS)[number];

/** 원본 엑셀 한글 컬럼명 (Import 자동매핑·Export 헤더 복원용) */
export const FIELD_LABELS: Record<StandardField, string> = {
  orderId: "주문ID",
  orderDate: "주문일자",
  region: "지역",
  country: "국가",
  category: "제품분류",
  productName: "제품명",
  channel: "판매채널",
  customerType: "고객유형",
  salesRep: "영업담당자",
  quantity: "판매수량",
  unitPrice: "단가(USD)",
  discountRate: "할인율",
  revenue: "매출액(USD)",
  cogs: "매출원가(USD)",
  profit: "영업이익(USD)",
};

/** Import 시 매핑이 없으면 저장 불가한 필수 필드 */
export const REQUIRED_FIELDS: StandardField[] = [
  "orderId",
  "orderDate",
  "quantity",
  "unitPrice",
];

/** 매핑 타깃: 표준 필드 | 커스텀 컬럼(extraFields) | 제외 */
export type MappingTarget = StandardField | "__extra__" | "__skip__";
export type ColumnMapping = Record<string, { target: MappingTarget }>;
