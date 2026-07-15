# 19_BuildPlan_qcost.md — Q-cost 관리 SaaS 개발 단계 계획서

> 버전: v1.0 | 갱신: 2026-07-15 | 기준선 결정: **기존 리포 확장** + **고정 세션 먼저(인증 후반)**
> 한 Phase = 한 세션 = 한 커밋. 새 세션은 "Phase N 진행" 한 줄로 이어감.
> ★ = 위험/핵심(실측 검증·계약 확정). 크면 착수 시 그 자리에서 a/b로 반 쪼갬.

---

## 기준선 (재사용 / 신규)

| 구분 | 기존 kpi-board 재사용 | Q-cost 신규·교체 |
|---|---|---|
| 스택 | Next 15·Prisma·xlsx·zod·vitest·tailwind | — |
| 컴포넌트 | 레이아웃 프레임(Topbar/Sidebar/ActionBar)·DataTable·ImportZone·KpiCard·ChartCard·theme·format | 13화면 페이지·MonthPicker·PlantPicker·ConfidentialBanner·HelpButton |
| lib | excel/format 패턴·prisma 클라이언트 | calc/formulas·agg·zod 스키마·db/tenant(고정세션) |
| DB | — | 11테이블 전면 교체(Organization~AuditLog) |
| API | import/export 패턴 | 30여 엔드포인트 신규 |

---

## 전체 단계 (12 Phase)

| Phase | 이름 | 핵심 산출물 | 크기 | 상태 |
|---|---|---|---|---|
| 0 | 부트스트랩·문서정리 | docs/ 정리, 고정세션 헬퍼, 기존 kpi-board 격리 | S | ✅ 0a2fdd9 |
| 1 | DB 스키마 + seed | 11테이블 schema.prisma, 마이그레이션, 34코드 seed | M | ✅ init_qcost |
| 2 ★ | lib 계산·엑셀 + 단위테스트 | formulas·excel + 실측검증(26,236.435) | M | ✅ 2a(formulas 16) + 2b(excel 파서 13) = 29테스트. agg는 Phase 6로 |
| 3 | 레이아웃 프레임 + 고정세션 | AppFrame·13항목 Sidebar·ActionBar·테마3종·MonthPicker | M | ✅ frame·13라우트·spay테마3종·피커. 테마지속=쿠키(Setting 테이블 부재→DB저장 후속) |
| 4 ★ | API-A: cost 원장 | cost-entries CRUD + import/export + 마감/권한 가드 | L | ✅ 4a CRUD+가드+감사 / 4b import(멱등:공장+파일월 교체)·export. 실측 Import→26,236.435·재Import 멱등·Export 왕복 15검증 |
| 5 | API-B: 매출·목표·마스터 | sales·targets·codes·rates(기밀) + import | M | ✅ 5a sales·targets(매출 누적 8,210,600·비율경고) / 5b codes·rates(임률파서·VIEWER 403). 실측 12+18검증 |
| 6 | API-C: 대시보드·분석 계산 | dashboard·trend·dept·paf·report (GET 계산) | M | ✅ agg 빌더 + 6라우트. dashboard=엑셀 DASHBOARD 부동소수점 일치(골든7+실측21) |
| 7 ★ | 화면-home 대시보드 | 인터랙티브 차트·드릴다운·KPI 3종 | L | ✅ Chart.js 이식(KPI·월추이콤보·PAF/부서도넛 드릴다운·부서스택·TOP10·버블·상세표). 실DB API·드릴다운 로직 검증 |
| 8 | 화면-입력군 | cost(Import매핑모달)·sales·target | L | ✅ cost(인라인그리드+Import 미리보기모달)·sales·target. 신규저장→재조회 유지·dryRun 미리보기 검증(8) |
| 9 | 화면-분석군 | trend·dept·paf·report + Export | M | ◑ 화면4종+Export3엔드포인트 완성(build·tsc·69테스트 green). 라이브 검증은 로컬 DB 재시작 후 verify-phase9 |
| 10 | 화면-마스터/운영군 | code·rate🔒·close·org·user | M | ☐ |
| 11 ★ | 인증·테넌트 + 전체검증·마감 | NextAuth·역할가드·미들웨어 → 실측 왕복검증·README·AGENTS | L | ☐ |

---

## 각 단계 상세 (목표 · DoD · 커밋)

### Phase 0 — 부트스트랩·문서정리 (S)
- docs/ 정리(01~18), data/ v7 엑셀 픽스처 확인, `lib/session.ts`(orgId=1·role 고정 목 세션), 기존 kpi-board 라우트/페이지 `(legacy)` 격리(삭제 X).
- **DoD:** `npm run dev` 기동, 문서 트리 = 프로젝트맵 §1.
- **커밋:** `chore: Q-cost 부트스트랩 — 문서정리·고정세션 헬퍼`

### Phase 1 — DB 스키마 + seed (M)
- DB구성 §2 그대로 11테이블, 마이그레이션, seed=표준 34코드만(A1~11·P1~9·IF1~8·EF1~6). 더미 금지.
- **DoD:** migrate 성공, seed 후 QcostCode 34행.
- **커밋:** `feat: DB 11테이블 스키마·마이그레이션·34코드 seed`

### Phase 2 ★ — lib 계산·엑셀 + 단위테스트 (M)
- `formulas.ts`(인건비=hours×hc×rate, 합계, 누적, 목표금액, KPI 3종), `agg.ts`, `excel.ts`(v7 부서시트 파서). TDD: 실측 먼저 — 총 26,236.435 / 금월 9,590 / KPI 0.0605%·0.1373%·100%.
- **DoD:** 실측 테스트 전부 통과.
- **커밋:** `feat: calc/agg/excel lib + 실측 검증테스트`

### Phase 3 — 레이아웃 프레임 + 고정세션 (M)
- 기존 프레임 재사용, 13항목 사이드바(대시보드/입력/분석/마스터/운영), ActionBar(저장·Import·Export), 테마 3종, MonthPicker·PlantPicker·ConfidentialBanner·HelpButton 골격.
- **DoD:** 빈 13라우트가 프레임 안에서 전환. ✅ 달성(build 17페이지·dev 스모크: 사이드바 active·crumb·피커·기밀배너 확인).
- **구현 메모:** 테마는 v7 정본 **spay-dark/light/mint**(레거시 blue/emerald/light 교체). 지속은 **쿠키**(Setting 테이블 없음 → DB 사용자설정 저장은 스키마 결정 후 후속). 라우트는 `app/(main)/` 그룹, 프레임은 `app/(main)/layout.tsx`(고정세션 org·plant 주입). 레거시 kpi-board 컴포넌트(layout·dashboard·table·import) `_legacy/components/`로 격리.
- **커밋:** `feat: 레이아웃 프레임·테마3종·공통 피커`

### Phase 4 ★ — API-A: cost 원장 (L, 필요시 4a/4b 분할)
- `/api/cost-entries` GET(계산 laborCost·total·summary)·POST·PATCH·DELETE, `/import`(v7 파싱→검증→트랜잭션 upsert), `/export`(xlsx). 마감월 423·권한·계산필드 400 가드, AuditLog.
- **DoD:** import→GET 합계 26,236.435 일치, 재import 멱등, export 왕복. ✅ 달성(실측 스크립트 4a 13검증 + 4b 15검증, 전체 47테스트 green).
- **구현 메모(4b 결정):** CostEntry 자연키 부재 → **재Import 멱등 = «공장 + 파일에 있는 yearMonth»만 트랜잭션 삭제 후 삽입**(사용자 결정 2026-07-15). 대상 월 하나라도 마감이면 원자적 423. cost import는 부서시트만 저장(매출·코드 시트는 Phase 5 각 엔드포인트). 인프라: lib/errors·http(envelope)·db/tenant(가드·감사)·zod·serialize·import/costImport·export/costExport. 실측 데이터 49건이 dev DB에 상주(멱등이라 재실행 안전).
- **커밋:** 4a `feat: Phase 4a — cost-entries CRUD + 가드 + AuditLog` / 4b `feat: cost 원장 Import/Export·멱등`

### Phase 5 — API-B: 매출·목표·마스터 (M)
- `/api/sales`(누적·전월대비)·`/targets`(비율합≠1% 경고)·`/codes`·`/rates`(MANAGER·기밀)·각 import.
- **DoD:** 매출 import→누적 검증, VIEWER의 rates 403. ✅ 달성(매출 누적 8,210,600 / VIEWER·EDITOR rates 403, lookup은 EDITOR 값만).
- **구현 메모:** 5a=sales(GET누적·전월대비/PUT·import·export)·targets(GET환산금액·PUT비율합경고). 5b=codes(GET/CRUD/409/import 명칭갱신)·rates(GET MANAGER기밀/PUT·import ADMIN/lookup EDITOR값만). 임률파서 `lib/excel.parseRates`(S1~13+용기단가 S10-x, 실측 37건). **역할 가드 실측용 개발전용 헤더 `x-qcost-debug-role`**(getSession, NODE_ENV≠production 한정 — Phase 11 실인증 시 제거). 실측 `verify-phase5a.mjs`(12)·`verify-phase5b.mjs`(18).
- **커밋:** 5a `feat: Phase 5a — sales·targets API` / 5b `feat: Phase 5b — codes·rates API·임률파서`

### Phase 6 — API-C: 대시보드·분석 계산 (M)
- `/api/dashboard`(DASHBOARD 1:1)·`/trend`·`/analytics/dept`·`/analytics/paf`·`/report/monthly(+export)`. 전부 GET 계산.
- **DoD:** dashboard 응답이 엑셀 스냅샷과 소수점 일치. ✅ 달성(부동소수점까지 일치: 실패비율 0.06048221350078493·총비율 0.1372916535845107 = DASHBOARD C27/C28).
- **구현 메모:** 집계는 `lib/calc/agg.ts`(순수: buildDashboard·buildTrend·buildDept·buildPaf, monthEntries/cumulativeEntries) — KPI 분모=AnnualTarget.targetSales(19,110,000, 실적매출 아님). 로더 `lib/query/agg.ts`(loadAggEntries/DeptNames/Target)·`lib/query/costEntries.ts`. 라우트 dashboard·trend·analytics/dept(mode month|cum)·analytics/paf·report/monthly(+export 3시트, MANAGER). 검증 tests/agg-dashboard(골든7)·verify-phase6(실측21).
- **커밋:** `feat: Phase 6 — dashboard·trend·dept·paf·report 계산 API`

### Phase 7 ★ — 화면 home 대시보드 (L)
- v7 통합 HTML 인터랙티브 대시보드 이식(코드 이식 X, 데이터는 API): KPI 4카드·PAF도넛 드릴다운·부서 스택·월추이, MonthPicker/부서필터 연동.
- **DoD:** 실 DB 수치·드릴다운 동작. ✅ 달성(SSR 200 + 3 API(dashboard·analytics/dept·cost-entries) 실측 · 드릴다운/필터/TOP10 순수로직 7테스트).
- **구현 메모:** `components/dashboard/HomeDashboard.tsx`(client, Chart.js). 데이터=서버 계산 API만(KPI·비율·집계 재구현 금지 — TOP10/버블/표는 서버가 준 row.total 그룹핑만). 파생로직은 `lib/dashboard/filter.ts`(cumulativeRows·applyFilters·toggle·topCodes)로 분리·단위검증. 도넛 조각 클릭→분류/부서 드릴다운(재클릭 해제). 브라우저 자동화(playwright) 미설치 → 클릭은 순수로직 테스트로 대체.
- **커밋:** `feat: Phase 7 — home 인터랙티브 대시보드(Chart.js·드릴다운)`

### Phase 8 — 화면 입력군 (L)
- `cost`(DataTable 인라인 + ImportZone + F1 컬럼매핑 모달), `sales`, `target`.
- **DoD:** 신규 건 저장→새로고침 유지, Import 매핑→저장. ✅ 달성(신규 POST→GET persist·PUT persist·Import dryRun 미리보기→확정 저장).
- **구현 메모:** v7은 고정 템플릿이라 임의 컬럼매핑 대신 **Import 미리보기 모달**(dryRun=1 서버 파싱→삽입건수·교체월·반려·경고 표시→확정). cost=인라인 편집 그리드(POST/PATCH/DELETE, 인건비·합계는 lib/calc/formulas로 표시만). sales=12개월 PUT+import+export. target=목표비율(%) 입력→환산금액·비율합 경고. 신규 GET /api/departments(list). 입력화면은 서버 page가 session.plantId 주입. 검증 verify-phase8a(8).
- **커밋:** `feat: Phase 8 — cost·sales·target 입력 화면 + Import 미리보기 모달`

### Phase 9 — 화면 분석군 (M)
- `trend`·`dept`·`paf`·`report` + 각 Export 버튼.
- **DoD:** 각 화면 API 연동·Export 다운로드. ◑ 코드 완성·build 통과. 라이브 검증(verify-phase9)은 로컬 DB 재시작 후 수행 예정(2026-07-16 세션에서 postmaster 교착으로 보류).
- **구현 메모:** 화면 `components/analytics/{Trend,Dept,Paf,Report}Screen.tsx`(client, /api/trend·analytics/dept·analytics/paf·report/monthly 조회 + Chart.js). 공용 `components/charts/Chartjs.tsx`(생명주기+useThemeTick)·`lib/ui/cat.ts`(분류 색/라벨). Export: 신규 `/api/trend/export`·`/api/analytics/dept/export`·`/api/analytics/paf/export`(+기존 report/export) — `lib/export/analyticsExport.ts`·`lib/export/stream.ts`(xlsxResponse). 데이터는 서버 계산 API만.
- **커밋:** `feat: Phase 9 — trend·dept·paf·report 화면 + Export`

### Phase 10 — 화면 마스터/운영군 (M)
- `code`·`rate`(🔒 MANAGER)·`close`(월마감)·`org`·`user`.
- **DoD:** 마감 후 해당월 입력 423, 재오픈 동작.
- **커밋:** `feat: code·rate·close·org·user 화면`

### Phase 11 ★ — 인증·테넌트 + 전체검증·마감 (L)
- 고정세션→NextAuth Credentials 교체, 역할 가드·orgId 미들웨어 강제. PRD §6 4항목 재검증(왕복·403·유지), README_실행방법·AGENTS·프로젝트맵 "파일경로 확정".
- **DoD:** PRD §6 전부 통과.
- **커밋:** `feat: NextAuth·테넌트격리 + 전체 실측검증·문서마감`

---

## 진행 규칙
- 한 Phase = 한 세션 = 한 커밋. 착수 시 크면 a/b 분할.
- 절대원칙 공통: 목업·하드코딩 집계 금지 / 계산값 저장 금지 / upsert 멱등 / 모든 쿼리 orgId 조건.
- ★ Phase(2·4·7·11)는 실측·계약 확정 구간 — 검증 통과 없이 다음 Phase 금지.

*변경이력: v1.0 (2026-07-15) 최초 작성.*
