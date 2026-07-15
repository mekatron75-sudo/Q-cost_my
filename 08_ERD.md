# ERD.md — 품질비용(Q-cost) 관리 SaaS (mermaid 정본)

> 버전: v1.0 | 갱신: 2026-07-14 | 정본 스키마: DB구성_v1.0_확정판.md (§2 Prisma)
> schema.prisma 변경 커밋은 이 파일 동시 갱신 필수 — 아니면 커밋 거부 (CLAUDE.md §3-2).

---

```mermaid
erDiagram
  %% ===== 테넌트 계층 =====
  Organization ||--o{ Plant : "orgId"
  Organization ||--o{ Department : "orgId"
  Organization ||--o{ User : "orgId"
  Department |o--o{ User : "deptId(소속)"

  %% ===== 핵심 원장 사슬 =====
  Plant ||--o{ CostEntry : "plantId"
  Department ||--o{ CostEntry : "deptId(D열)"
  QcostCode ||--o{ CostEntry : "codeId(F열)"

  %% ===== 매출·목표·KPI =====
  Plant ||--o{ MonthlySales : "월별 매출액"
  Plant ||--o{ AnnualTarget : "연간 목표(비율 4종)"

  %% ===== 마스터·운영 =====
  Plant ||--o{ RateItem : "임률·단가(기밀)"
  Plant ||--o{ MonthClose : "월마감 잠금"
  Organization ||--o{ AuditLog : "변경이력"

  Organization { string id PK  string name }
  Plant { string id PK  string orgId FK  string name }
  Department { string id PK  string orgId FK  string name  int sortNo }
  User { string id PK  string orgId FK  string deptId FK  string email  string role }
  QcostCode { string id PK  string orgId  string category "A/P/IF/EF"  string code "A1..EF6"  string name  string cycle }
  CostEntry { string id PK  string plantId FK  string deptId FK  string codeId FK  date occurredOn  string yearMonth  string detail  decimal hours  decimal headcount  decimal rate  decimal materialCost  decimal outsourceCost  decimal travelCost  decimal feeCost  decimal disposalCost  decimal etcCost }
  MonthlySales { string id PK  string plantId FK  int year  int month  decimal amount }
  AnnualTarget { string id PK  string plantId FK  int year  decimal targetSales  decimal ratioA  decimal ratioP  decimal ratioIF  decimal ratioEF }
  RateItem { string id PK  string plantId FK  string group  string code "S1..S13"  decimal value  bool isConfidential }
  MonthClose { string id PK  string plantId FK  string yearMonth  datetime closedAt }
  AuditLog { string id PK  string orgId FK  string action  string table_  json diff }
```

## 계산 파생(저장 안 함 — 점선 개념)

- CostEntry → 인건비(L)·합계(S): formulas.ts
- CostEntry Σ → DASHBOARD 금월/누적/부서별 집계
- MonthlySales Σ → 누적매출·전월대비
- AnnualTarget × ratio → 분류별 목표금액 → KPI 3종

---
*변경이력: v1.0 (2026-07-14) 최초 작성.*
