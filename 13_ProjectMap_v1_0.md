# 앱파일구성_프로젝트맵_v1.0.md — 품질비용(Q-cost) 관리 SaaS

> 버전: v1.0 | 갱신: 2026-07-16 | 개발하며 "파일경로 확정" 열을 채운다(AGENTS §2).
> 스택: Next.js(App Router) + TypeScript + PostgreSQL + Prisma + SheetJS + Recharts + NextAuth.

---

## 1. 폴더 트리 (qcost-app/)

```
qcost-app/
├─ CLAUDE.md  AGENTS.md  02_SUBCLAUDE.md  README_실행방법.md  최종지시문.md
├─ docs/                       # 본 문서 세트 (단일 진실)
│  ├─ DB구성_v1.0_확정판.md ★  ERD.md  ERD_실데이터연계.md  ERD_뷰어.html
│  ├─ API명세_v1.0.md  각기능별_기술문서_v1.0.md  앱파일구성_프로젝트맵_v1.0.md
│  ├─ PRD_제품기획서.md  wireframe정의서.md  화면정의서.md  디자인규칙.md  CSS가이드.md
│  └─ help/{화면ID}.md         # 화면별 도움말 (❓버튼 로드)
├─ data/
│  └─ 20260709_MEGC_품질비용관리_Q-cost_v7__당진공장6월정리본_-_v1.xlsx  # 검증 픽스처
├─ 기획화면/ 기획화면_qcost_v1.html   # 시각 참고 전용 — 코드 이식 금지
├─ prisma/ schema.prisma  seed.ts     # 시드=표준 34코드만
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx  globals.css  (auth)/login/page.tsx
│  │  ├─ (main)/home|cost|sales|target|trend|dept|paf|report|code|rate|close|org|user/page.tsx
│  │  └─ api/ …(§2 표의 API 열과 1:1)
│  ├─ components/ frame/(AppFrame·TopBar·Sidebar·ActionBar)
│  │              table/CompactTable  kpi/(KpiCard·KpiStrip)
│  │              common/(MonthPicker·PlantPicker·ImportResultPanel·ConfidentialBanner·HelpButton)
│  ├─ lib/ calc/formulas.ts ★  excel.ts  db/tenant.ts  auth.ts  zod/
│  └─ hooks/ useExcelImport.ts  useExcelExport.ts
└─ tests/ formulas.test.ts ★  import-v7.test.ts(픽스처 검증)  api/*.test.ts
```

## 2. 화면 → API → 테이블 맵 (13화면)

| ID | 화면 | 유형 | 주 API | 주 테이블 | 최소 역할 | 파일경로 확정 |
|---|---|---|---|---|---|---|
| home | 대시보드 | A | /api/dashboard | CostEntry·Sales·Target(계산) | VIEWER | |
| cost | 품질비용 입력 | B | /api/cost-entries(+import/export) | CostEntry | EDITOR | |
| sales | 매출 입력 | B | /api/sales | MonthlySales | MANAGER | |
| target | 연간 목표 | B | /api/targets | AnnualTarget | ADMIN | |
| trend | 월별 추이 | E | /api/trend | (계산) | VIEWER | ✅ app/(main)/trend/page.tsx · /api/trend(+export) |
| dept | 부서별 분석 | E | /api/analytics/dept | (계산) | VIEWER | ✅ app/(main)/dept/page.tsx · /api/analytics/dept(+export) |
| paf | PAF 구조 분석 | E | /api/analytics/paf | (계산) | VIEWER | ✅ app/(main)/paf/page.tsx · /api/analytics/paf(+export) |
| report | 월간 리포트 | E | /api/report/monthly(+export) | (계산) | MANAGER | ✅ app/(main)/report/page.tsx · /api/report/monthly(+export) |
| code | Q-cost 체계 | B | /api/codes | QcostCode | VIEWER(쓰기 ADMIN) | |
| rate | 임률·단가 🔒 | B | /api/rates(+import) | RateItem | MANAGER(쓰기 ADMIN) | |
| close | 월마감 | B | /api/close | MonthClose | MANAGER | |
| org | 조직 관리 | B | /api/plants·/api/departments | Plant·Department | ADMIN | |
| user | 사용자·권한 | B | /api/users | User | ADMIN | |

유형: A=대시보드, B=목록+인라인편집, E=분석/리포트(READ 전용) — wireframe정의서 §2.

## 3. 사이드바 그룹

```
[대시보드] home
[입력]     cost · sales
[분석]     trend · dept · paf · report
[마스터]   code · rate🔒 · target
[운영]     close · org · user
```

## 4. 파일 헤더 주석 규칙

모든 소스 파일 상단 ≤20행: 역할 / 연결(화면ID=라우트=API) / ✅해야할것 / ⛔하지말것 / 최근변경 1줄. grep-friendly: `home` 화면 = `/home` 라우트 = `/api/dashboard`.

## 5. 개발 진행 상태 (Phase)

| Phase | 범위 | 상태 |
|---|---|---|
| 6 | dashboard·trend·dept·paf·report 계산 API (GET) | ✅ 완료 |
| 7 | home 인터랙티브 대시보드 (Chart.js·드릴다운) | ✅ 완료 |
| 8 | cost·sales·target 입력 화면 + Import 미리보기 모달 | ✅ 완료 |
| 9 | trend·dept·paf·report 화면 + Export | ✅ **완료** |

**Phase 9 검증 결과 (2026-07-16, `scripts/verify-phase9.mjs` 12 pass / 0 fail):**
- SSR 4화면(trend·dept·paf·report) 200 · 각 계산 API·Export(xlsx) 정상
- 실측 일치: 금월 Q-cost 9,590 · 누적 26,236.435 · 예방+평가 14,678.284 · 실패 11,558.151
- build ✅ · tsc --noEmit ✅ · 단위 테스트 69/69 ✅

---
*변경이력: v1.0 (2026-07-14) 최초 작성. (2026-07-16) Phase 9 완료 반영 — 분석 4화면 파일경로 확정 + §5 진행 상태 추가.*
