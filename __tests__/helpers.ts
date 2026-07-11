/**
 * __tests__/helpers.ts
 * 역할: 통합 테스트 공용 헬퍼 — 테스트 워크북 생성, DB 초기화, 실측 파일 경로
 * 연결: import.test.ts / dashboard.test.ts / export.test.ts
 * ✅할것: 합성 데이터의 기대값은 여기서 계산해 상수로 노출(테스트 간 일관성)
 * ⛔말것: 개발 DB 접근 금지(vitest env가 kpi_board_test로 고정)
 * 최근변경: 2026-07-11 최초 작성
 */
import * as XLSX from "xlsx";
import path from "node:path";
import fs from "node:fs";
import { prisma } from "@/lib/prisma";

export const COMPANY_ID = 1;

/** 실측 검증용 원본 파일 (없으면 해당 테스트 skip) */
export const DATA_DIR = path.resolve(__dirname, "..", "data");
export const SS_2021 = path.join(DATA_DIR, "SS_Y2021.xlsx");
export const SS_2022 = path.join(DATA_DIR, "SS_Y2022.xlsx");
export const hasRealData = () => fs.existsSync(SS_2021) && fs.existsSync(SS_2022);

/** 표준 15컬럼 한글 헤더 (+ 커스텀 컬럼 "담당부서") */
export const TEST_HEADERS = [
  "주문ID", "주문일자", "지역", "국가", "제품분류", "제품명", "판매채널",
  "고객유형", "영업담당자", "판매수량", "단가(USD)", "할인율",
  "매출액(USD)", "매출원가(USD)", "영업이익(USD)", "담당부서",
];

export interface TestRowSpec {
  orderId: string;
  date: string; // YYYY-MM-DD
  region: string;
  country: string;
  category: string;
  product: string;
  channel: string;
  custType: string;
  rep: string;
  qty: number;
  price: number;
  disc: number; // 0~1
  cogs: number;
  dept?: string;
  /** 캐시값 조작: 지정 시 매출액 셀에 이 값을 넣음(수식 캐시 시나리오) */
  cachedRevenue?: number | null;
}

export function expectedRevenue(r: TestRowSpec): number {
  return Math.round(r.qty * r.price * (1 - r.disc) * 100) / 100;
}
export function expectedProfit(r: TestRowSpec): number {
  return Math.round((expectedRevenue(r) - r.cogs) * 100) / 100;
}

/** 합성 5행 — 2021년 3행 + 2022년 2행, 지역/분류/담당자 분산 */
export const ROWS_A: TestRowSpec[] = [
  { orderId: "T-001", date: "2021-01-15", region: "아시아", country: "한국", category: "스마트폰", product: "Galaxy S21", channel: "온라인몰", custType: "개인", rep: "Kim", qty: 10, price: 100, disc: 0.1, cogs: 500, dept: "해외영업1팀" },
  { orderId: "T-002", date: "2021-02-20", region: "아시아", country: "일본", category: "태블릿", product: "Tab S8", channel: "오프라인 매장", custType: "기업", rep: "Lee", qty: 5, price: 200, disc: 0, cogs: 600, dept: "해외영업2팀" },
  { orderId: "T-003", date: "2021-12-01", region: "유럽", country: "독일", category: "스마트폰", product: "Galaxy Z Flip3", channel: "온라인몰", custType: "공공기관", rep: "Kim", qty: 2, price: 999, disc: 0.054, cogs: 1200 },
  { orderId: "T-004", date: "2022-03-10", region: "북미", country: "미국", category: "웨어러블", product: "Watch 5", channel: "대리점", custType: "개인", rep: "Park", qty: 20, price: 50, disc: 0.2, cogs: 400, dept: "해외영업1팀" },
  { orderId: "T-005", date: "2022-07-04", region: "유럽", country: "프랑스", category: "스마트폰", product: "Galaxy S22", channel: "온라인몰", custType: "기업", rep: "Lee", qty: 3, price: 800, disc: 0.1, cogs: 1500 },
];

export const SUM_REVENUE_A = ROWS_A.reduce((s, r) => s + expectedRevenue(r), 0);
export const SUM_PROFIT_A = ROWS_A.reduce((s, r) => s + expectedProfit(r), 0);

/** spec 배열 → xlsx buffer. 매출액/영업이익은 캐시값(계산값) 셀로 기록 */
export function buildTestXlsx(rows: TestRowSpec[]): Buffer {
  const aoa: unknown[][] = [TEST_HEADERS];
  for (const r of rows) {
    const rev = r.cachedRevenue === undefined ? expectedRevenue(r) : r.cachedRevenue;
    aoa.push([
      r.orderId, r.date, r.region, r.country, r.category, r.product, r.channel,
      r.custType, r.rep, r.qty, r.price, r.disc,
      rev, r.cogs, rev == null ? null : Math.round((rev - r.cogs) * 100) / 100,
      r.dept ?? null,
    ]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

/** 테스트 DB 초기화: 회사·데이터 리셋 */
export async function resetDb() {
  await prisma.salesRecord.deleteMany({});
  await prisma.importLog.deleteMany({});
  await prisma.mappingProfile.deleteMany({});
  await prisma.company.upsert({
    where: { id: COMPANY_ID },
    update: {},
    create: { id: COMPANY_ID, name: "(주)데모전자" },
  });
}
