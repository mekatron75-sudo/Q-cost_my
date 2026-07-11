# DB구성.md — KPI Board 데이터베이스 설계 (★최우선 문서)

> 3단계 산출물. **이 문서가 확정되기 전에는 화면 개발을 시작하지 않는다.**
> DB: PostgreSQL / ORM: Prisma. 1차 범위는 영업·매출 부문. 다른 부문은 확장 씨앗만 심는다.

---

## 1. 설계 원칙 (기획 대화에서 확정된 결정)

1. **companyId 선반영** — 1차는 설치형 단일 회사(companyId=1 고정)지만 모든 데이터 테이블에 포함. 2차 멀티테넌트 시 DB 변경 없이 로그인만 추가.
2. **표준 15컬럼은 정식 컬럼, 고객 고유 컬럼은 extraFields(JSONB)** — 대시보드 집계는 정식 컬럼으로, 커스텀 컬럼은 조회·Export에서 원본 컬럼명 그대로 복원.
3. **주문ID 기준 upsert** — `@@unique([companyId, orderId])`, 중복 Import 시 덮어쓰기.
4. **수식 컬럼 방어** — 매출액·영업이익은 Import 시 서버에서 항상 재계산 검증: `revenue = qty × unitPrice × (1 - discountRate)`, `profit = revenue - cogs`. 엑셀 캐시값과 1% 이상 차이 나면 재계산값 채택 + 경고 로그.
5. **부문 확장 구조** — Department 테이블을 만들고 영업(SALES)만 활성 시드. 2차에서 부문별 데이터 테이블 추가(품질·설비 등은 컬럼이 완전히 달라 테이블 분리 방침).

## 2. ER 개요

```
Company 1 ─── * Department (부문, 1차: SALES만 active)
Company 1 ─── * SalesRecord (영업·매출 원본 행)
Company 1 ─── * MappingProfile (컬럼 매핑 프로필)
Company 1 ─── * ImportLog (Import 이력)
Company 1 ─── * Setting (key-value 설정: 테마 등)
```

## 3. Prisma Schema (그대로 사용)

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

model Company {
  id        Int      @id @default(autoincrement())
  name      String
  createdAt DateTime @default(now())
  departments Department[]
  salesRecords SalesRecord[]
  mappingProfiles MappingProfile[]
  importLogs ImportLog[]
  settings  Setting[]
}

model Department {
  id        Int     @id @default(autoincrement())
  companyId Int
  code      String  // SALES, DEV, PROD, QUALITY, PURCHASE, MATERIAL, EQUIPMENT
  name      String  // 영업·매출, 개발, 생산, 품질, 구매, 자재, 설비
  isActive  Boolean @default(false) // 1차: SALES만 true
  sortOrder Int     @default(0)
  company   Company @relation(fields: [companyId], references: [id])
  @@unique([companyId, code])
}

model SalesRecord {
  id           Int      @id @default(autoincrement())
  companyId    Int
  orderId      String              // 주문ID
  orderDate    DateTime            // 주문일자
  region       String              // 지역
  country      String              // 국가
  category     String              // 제품분류
  productName  String              // 제품명
  channel      String              // 판매채널
  customerType String              // 고객유형
  salesRep     String              // 영업담당자
  quantity     Int                 // 판매수량
  unitPrice    Decimal @db.Decimal(12,2)  // 단가(USD)
  discountRate Decimal @db.Decimal(6,4)   // 할인율 (0.054 = 5.4%)
  revenue      Decimal @db.Decimal(14,2)  // 매출액(USD) — 서버 재계산 검증
  cogs         Decimal @db.Decimal(14,2)  // 매출원가(USD)
  profit       Decimal @db.Decimal(14,2)  // 영업이익(USD) — 서버 재계산 검증
  extraFields  Json?               // 고객 고유 컬럼 {"담당부서":"해외영업1팀", ...}
  importLogId  Int?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  company      Company  @relation(fields: [companyId], references: [id])
  importLog    ImportLog? @relation(fields: [importLogId], references: [id])
  @@unique([companyId, orderId])          // upsert 키
  @@index([companyId, orderDate])
  @@index([companyId, region])
  @@index([companyId, category])
  @@index([companyId, salesRep])
}

model MappingProfile {
  id        Int      @id @default(autoincrement())
  companyId Int
  name      String                 // 예: "본사 표준", "A대리점 양식"
  mapping   Json                   // {"엑셀컬럼명": {"target":"orderId"} | {"target":"__extra__"} | {"target":"__skip__"}}
  createdAt DateTime @default(now())
  company   Company @relation(fields: [companyId], references: [id])
  @@unique([companyId, name])
}

model ImportLog {
  id         Int      @id @default(autoincrement())
  companyId  Int
  fileName   String
  totalRows  Int
  inserted   Int
  updated    Int
  failed     Int
  failDetail Json?                 // [{row:12, reason:"주문일자 형식 오류"}]
  createdAt  DateTime @default(now())
  company    Company @relation(fields: [companyId], references: [id])
  records    SalesRecord[]
}

model Setting {
  id        Int    @id @default(autoincrement())
  companyId Int
  key       String                 // "theme", "companyDisplayName"
  value     String
  company   Company @relation(fields: [companyId], references: [id])
  @@unique([companyId, key])
}
```

## 4. 시드 데이터 (prisma/seed.ts)

- Company: id=1, name="(주)데모전자"
- Department 7건: SALES(active) / DEV / PROD / QUALITY / PURCHASE / MATERIAL / EQUIPMENT
- Setting: theme=blue

## 5. 타입·검증 규칙

| 필드 | 규칙 |
|---|---|
| orderId | 필수, 문자열, 회사 내 유일 |
| orderDate | 필수. 엑셀 날짜(serial number)·문자열(YYYY-MM-DD) 모두 파싱 |
| quantity | 정수 ≥ 0 |
| unitPrice, cogs | 숫자 ≥ 0 |
| discountRate | 0 ≤ x ≤ 1 (엑셀에 22.4% 형태면 /100 변환) |
| revenue, profit | **항상 서버 재계산으로 검증** (원칙 4) |
| extraFields | 표준 매핑 안 된 컬럼 전부, 원본 컬럼명 키 그대로 |

## 6. 대표 집계 쿼리 (API에서 사용)

- KPI: `SUM(revenue), SUM(profit), COUNT(*)` + 필터(연도=orderDate 범위, region, category)
- 월별: `date_trunc('month', orderDate)` 그룹 / 채널: `GROUP BY channel, customerType` (SUM profit)
- 담당자: `GROUP BY salesRep` → 매출 내림차순 / 버블: 담당자별 `AVG(discountRate), SUM(profit)/SUM(revenue), SUM(revenue)`
- 집계는 Prisma `groupBy` 우선, 월별 등 필요 시 `$queryRaw` 허용

## 7. 검증 기준 (완성 판정)

SS_Y2021 + SS_Y2022 Import 후: SalesRecord 1,033행(2021: 499 / 2022: 534),
전체 SUM(revenue)=$4,268,483 ±1, SUM(profit)=$1,037,201 ±1.
같은 파일 재Import 시 행 수 불변(updated=전체·inserted=0).
