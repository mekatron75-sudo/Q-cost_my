# DB구성_v1.0_확정판.md — 품질비용(Q-cost) 관리 SaaS ★최우선

> 버전: v1.0 | 갱신: 2026-07-14 | 근거: 당진공장 v7 엑셀 12시트 실측 + PRD v1.0
> **이 문서가 전 문서 중 최우선.** 스키마 임의 변경 금지 — 변경 필요 시 사용자 승인 + ERD.md 동반 갱신.
> 계산값(인건비·합계·누적매출·KPI)은 **저장하지 않는다.** GET 시 lib/calc/formulas.ts로 계산.

---

## 1. 테이블 총괄 (11개)

| # | 테이블 | 역할 | 원천(엑셀) |
|---|---|---|---|
| 1 | Organization | SaaS 테넌트(회사) | — (신규) |
| 2 | Plant | 공장 (예: 당진공장) | 파일명·시트 제목 |
| 3 | Department | 부서 (품질·생산·개발·물류·구매·영업+커스텀) | 부서 시트 6종 |
| 4 | User | 사용자·권한 | 작성자(F2) |
| 5 | QcostCode | Q-cost 체계 34코드 (A1~A11·P1~P9·IF1~IF8·EF1~EF6) | 체계(참조) |
| 6 | CostEntry | ★비용 건별 원장 (핵심) | 부서_입력 6시트 B5~S54 |
| 7 | MonthlySales | 월별 매출 | 매출_입력 |
| 8 | AnnualTarget | 연간 목표 (매출·분류별 비율) | DASHBOARD G열 |
| 9 | RateItem | 임률·단가 마스터 S1~S13 + 용기단가 (기밀) | 임률_단가표(참조) |
| 10 | MonthClose | 월마감 잠금 | — (신규) |
| 11 | AuditLog | 변경 이력 | — (신규) |

## 2. Prisma Schema (이대로 구현 — 정본)

```prisma
// prisma/schema.prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum Role { ADMIN MANAGER EDITOR VIEWER }
enum QcostCategory { A P IF EF }          // 평가·예방·내부실패·외부실패
enum Cycle { MONTHLY HALF CASE }          // 주기: 월·반기·건

model Organization {
  id        String   @id @default(cuid())
  name      String                         // 예: MEGC
  createdAt DateTime @default(now())
  plants      Plant[]
  users       User[]
  departments Department[]
}

model Plant {
  id     String @id @default(cuid())
  orgId  String
  name   String                            // 예: 당진공장
  org    Organization @relation(fields:[orgId], references:[id])
  entries CostEntry[]
  sales   MonthlySales[]
  targets AnnualTarget[]
  rates   RateItem[]
  closes  MonthClose[]
  @@unique([orgId, name])
}

model Department {
  id     String @id @default(cuid())
  orgId  String
  name   String                            // 품질·생산·개발·물류·구매·영업…
  sortNo Int    @default(0)
  org    Organization @relation(fields:[orgId], references:[id])
  users  User[]
  entries CostEntry[]
  @@unique([orgId, name])
}

model User {
  id        String  @id @default(cuid())
  orgId     String
  deptId    String?
  email     String  @unique
  name      String                          // 예: 이상봉
  password  String                          // bcrypt hash
  role      Role    @default(EDITOR)
  active    Boolean @default(true)
  org  Organization @relation(fields:[orgId], references:[id])
  dept Department?  @relation(fields:[deptId], references:[id])
  createdAt DateTime @default(now())
}

model QcostCode {
  id        String        @id @default(cuid())
  orgId     String                          // 테넌트별 커스텀 허용, 시드=표준 34코드
  category  QcostCategory                   // A / P / IF / EF
  code      String                          // A1…A11, P1…P9, IF1…IF8, EF1…EF6
  name      String                          // 항목 (예: 검교정비)
  definition String?                        // 정의
  formula   String?                         // 산출식 (표시용 텍스트)
  cycle     Cycle    @default(MONTHLY)      // 월/반기/건
  ownerDept String?                         // 담당 (표시용, 예: "생산/품질")
  active    Boolean  @default(true)
  entries   CostEntry[]
  @@unique([orgId, code])
}

model CostEntry {                           // ★핵심 원장 — 엑셀 B~S열 1:1
  id         String   @id @default(cuid())
  orgId      String
  plantId    String
  deptId     String                         // D열 부서
  codeId     String                         // F열 Code → QcostCode
  occurredOn DateTime                       // C열 발생일
  yearMonth  String                         // "2026-06" (occurredOn에서 파생·색인용)
  detail     String                         // H열 상세내용
  hours      Decimal? @db.Decimal(10,3)     // I열 투입시간(Hr)
  headcount  Decimal? @db.Decimal(10,2)     // J열 투입인원(명)
  rate       Decimal? @db.Decimal(10,3)     // K열 임률(천원/Hr)
  materialCost Decimal @default(0) @db.Decimal(14,3) // M열 자재비(천원)
  outsourceCost Decimal @default(0) @db.Decimal(14,3) // N열 외주비(천원)
  travelCost   Decimal @default(0) @db.Decimal(14,3) // O열 출장비(천원)
  feeCost      Decimal @default(0) @db.Decimal(14,3) // P열 수수료(천원)
  disposalCost Decimal @default(0) @db.Decimal(14,3) // Q열 폐기비(천원)
  etcCost      Decimal @default(0) @db.Decimal(14,3) // R열 기타(천원)
  // L열 인건비 = hours×headcount×rate, S열 합계 = 인건비+6종 → 저장 금지, GET 계산
  writerName String?                        // 시트 F2 작성자 (Import 시)
  createdBy  String?                        // User.id
  plant Plant      @relation(fields:[plantId], references:[id])
  dept  Department @relation(fields:[deptId], references:[id])
  code  QcostCode  @relation(fields:[codeId], references:[id])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@index([orgId, plantId, yearMonth])
  @@index([orgId, deptId, yearMonth])
}

model MonthlySales {                        // 매출_입력 시트
  id      String  @id @default(cuid())
  orgId   String
  plantId String
  year    Int                                // 2026
  month   Int                                // 1~12
  amount  Decimal @default(0) @db.Decimal(16,3) // 매출액(천원) — 누적·전월대비는 계산
  plant   Plant   @relation(fields:[plantId], references:[id])
  @@unique([plantId, year, month])
}

model AnnualTarget {                        // DASHBOARD 목표열
  id        String  @id @default(cuid())
  orgId     String
  plantId   String
  year      Int
  targetSales Decimal @db.Decimal(16,3)     // 목표 누적매출액 예: 19,110,000
  ratioA    Decimal @db.Decimal(6,4)        // 0.0030 (0.3%)
  ratioP    Decimal @db.Decimal(6,4)        // 0.0045
  ratioIF   Decimal @db.Decimal(6,4)        // 0.0005
  ratioEF   Decimal @db.Decimal(6,4)        // 0.0020  → 합 1%
  plant Plant @relation(fields:[plantId], references:[id])
  @@unique([plantId, year])
}

model RateItem {                            // 임률_단가표 — 기밀
  id      String  @id @default(cuid())
  orgId   String
  plantId String
  group   String                             // "S"(기준) | "CONTAINER"(공정별 용기단가)
  code    String                             // S1~S13, S10-1~…
  name    String                             // 예: 기술직 임률
  value   Decimal? @db.Decimal(16,4)         // 예: 23 / 0.0025
  unit    String?                            // 천원/Hr, %, 천원 …
  note    String?                            // 비고 (예: '25.12월 예금금리 2.7%)
  isConfidential Boolean @default(true)      // 인건비·임률·단가 전부 true
  plant Plant @relation(fields:[plantId], references:[id])
  @@unique([plantId, code])
}

model MonthClose {
  id        String   @id @default(cuid())
  orgId     String
  plantId   String
  yearMonth String                           // "2026-06"
  closedAt  DateTime @default(now())
  closedBy  String                           // User.id
  plant Plant @relation(fields:[plantId], references:[id])
  @@unique([plantId, yearMonth])
}

model AuditLog {
  id        String   @id @default(cuid())
  orgId     String
  userId    String?
  action    String                           // CREATE/UPDATE/DELETE/IMPORT/CLOSE/REOPEN
  table_    String   @map("table")
  targetId  String?
  diff      Json?
  createdAt DateTime @default(now())
  @@index([orgId, createdAt])
}
```

## 3. 계산 규칙 (formulas.ts — 저장 금지 항목)

| 항목 | 산식 | 엑셀 원천 |
|---|---|---|
| 인건비(L) | `hours × headcount × rate` (셋 중 null 있으면 0) | L열 수식 |
| 건 합계(S) | 인건비 + 자재+외주+출장+수수료+폐기+기타 | S열 수식 |
| 월 분류별 합계 | Σ 합계 where yearMonth·category | DASHBOARD C7~C10 |
| 누적 | Σ 1월~기준월 | DASHBOARD E열 |
| 목표금액 | targetSales × ratio | DASHBOARD G열 |
| 누적매출 | Σ amount (1~기준월) | 매출 D열 |
| 전월대비(%) | (당월-전월)÷전월×100, 전월 0이면 "-" | 매출 E열 |
| KPI 3종 | PRD §4 정본 | DASHBOARD C27~C29 |

## 4. 시드(Seed) 정책

- **표준 Q-cost 34코드**(체계(참조) 시트 그대로)만 시드. 조직 생성 시 복제.
- 더미 CostEntry·매출 시드 금지 — 빈 DB + 엑셀 Import로 시작.
- RateItem은 시드하지 않음(기밀·조직별 상이) — rate 화면 또는 Import로 입력.

## 5. 제약·무결성

1. CostEntry.yearMonth가 MonthClose에 존재하면 쓰기 423 반환.
2. CostEntry.codeId의 category와 화면 표시 분류는 항상 QcostCode 조인으로 파생(중복 저장 금지).
3. 삭제는 soft-delete 아님 — 실삭제 + AuditLog에 diff 보존.
4. 모든 조회·쓰기 쿼리는 세션의 orgId 필수 필터(테넌트 격리) — 미들웨어 강제.
5. Decimal 단위는 전부 **천원** (엑셀과 동일). 화면 표시만 콤마 포맷.

---
*변경이력: v1.0 (2026-07-14) 최초 확정 — v7 엑셀 실측 기반 11테이블.*
