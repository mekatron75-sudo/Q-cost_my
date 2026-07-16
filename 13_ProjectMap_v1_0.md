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
| code | Q-cost 체계 | B | /api/codes | QcostCode | VIEWER(쓰기 ADMIN) | ✅ app/(main)/code/page.tsx · components/master/CodeScreen.tsx(Export 전역할) · /api/codes(+[id]·import·export) |
| rate | 임률·단가 🔒 | B | /api/rates(+import) | RateItem | MANAGER(쓰기 ADMIN) | ✅ app/(main)/rate/page.tsx · components/master/RateScreen.tsx(Export ADMIN) · /api/rates(+import·lookup·export🔒ADMIN) |
| close | 월마감 | B | /api/close | MonthClose | MANAGER | ✅ app/(main)/close/page.tsx · components/ops/CloseScreen.tsx · /api/close(+[yearMonth]) |
| org | 조직 관리 | B | /api/plants·/api/departments | Plant·Department | ADMIN | ✅ app/(main)/org/page.tsx · components/ops/OrgScreen.tsx · /api/plants(+[id])·/api/departments(+[id]) |
| user | 사용자·권한 | B | /api/users | User | ADMIN | ✅ app/(main)/user/page.tsx · components/ops/UserScreen.tsx(생성폼·임시비번1회) · /api/users(GET·POST)·[id](PATCH+가드)·me/password(PATCH) |
| login | 로그인 | 인증 | /api/auth/[...nextauth] | User | — | ✅ app/(auth)/login/page.tsx · components/auth/LoginForm.tsx |
| change-password | 최초 비밀번호 변경 | 인증 | /api/users/me/password | User | (로그인) | ✅ app/(auth)/change-password/page.tsx · components/auth/ChangePasswordForm.tsx |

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
| 9 | trend·dept·paf·report 화면 + Export | ✅ 완료 |
| 10 | code·rate·close·org·user 마스터/운영 API + 화면 | ✅ **완료** |
| 11a | 인증 기반 — NextAuth Credentials·bcrypt·실세션 교체 | ✅ **완료** |
| 11b | 로그인·로그아웃·최초 비밀번호 변경·사용자 생성·수정 가드·화면 보호 | ✅ **완료** |
| 11c | 전 API 실세션 권한 강제·debug헤더 제거·전체검증·문서마감 | ✅ **완료** |

**Phase 9 검증 결과 (2026-07-16, `scripts/verify-phase9.mjs` 12 pass / 0 fail):**
- SSR 4화면(trend·dept·paf·report) 200 · 각 계산 API·Export(xlsx) 정상
- 실측 일치: 금월 Q-cost 9,590 · 누적 26,236.435 · 예방+평가 14,678.284 · 실패 11,558.151
- build ✅ · tsc --noEmit ✅ · 단위 테스트 69/69 ✅

**Phase 10 완료 (2026-07-16) — 마스터/운영군 5화면:**
- **10a (커밋 389c8f4)**: code·rate 마스터 화면 — `scripts/verify-phase10a.mjs` **15 pass / 0 fail** (CRUD·권한게이팅·409·rate 왕복 무오염)
- **10b (커밋 25a62aa)**: close·org·user API·화면 + 마감 423/재오픈 — `scripts/verify-phase10.mjs` **32 pass / 0 fail** (월마감 423·사유 재오픈·재저장, plant/dept 참조 409, user 역할·부서·활성 PATCH, departments GET 회귀없음)
- tsc --noEmit ✅ · 단위 테스트 69/69 ✅ · Next.js build ✅
- **Phase 11로 이관**: 사용자 생성·초대·비밀번호 / bcrypt / NextAuth·실제 로그인 / 실세션 기반 권한 강제(현재 고정세션+개발헤더)
- **Rate Export**: 현재 API 명세에 엔드포인트 없음 — 별도 요구사항 및 API 명세 확정 후 후속 단계에서 진행(Phase 11 확정 범위 아님)

**Phase 11a 완료 (2026-07-16) — 인증 기반(로그인·화면·전면 권한전환은 11b/11c):**
- **패키지**: `next-auth@4.24.14`(안정판, Next 15·React 19 호환) · `bcryptjs@3.0.3`(타입 번들 → @types 불필요)
- **DB (additive migration `20260715234541_add_user_password_change_fields`)**: User + `mustChangePassword Boolean @default(true)` · `passwordChangedAt DateTime?` (기존 데이터 불변)
- **파일경로 확정**:
  - `app/api/auth/[...nextauth]/route.ts` — NextAuth Credentials 엔드포인트(API명세 §1)
  - `lib/auth.ts` — authOptions + `hashPassword`·`verifyPassword`·`authorizeCredentials`(email·bcrypt·active)·`loadSessionUser`(권위 조회·비활성 차단)
  - `lib/session.ts` — `getSession()` 실세션 우선 + 미인증시 **production=401**·개발=고정세션 폴백(11c 폴백·debug헤더 제거)
  - `types/next-auth.d.ts` — User/Session/JWT 타입 확장(id·orgId·plantId·deptId·role)
  - `scripts/bootstrap-admin.mjs` — 1회성 초기 ADMIN(env 입력·활성ADMIN 존재시 거부·bcrypt만 저장·비밀번호 미출력)
  - `.env.example` — `NEXTAUTH_URL`·`NEXTAUTH_SECRET`(변수명·설명만, 실값은 .env)
- **검증**: `tests/auth.test.ts` 13 + `tests/session-guard.test.ts` 1 → 단위 **83/83** · `scripts/verify-phase11a.mjs` **11 pass / 0 fail**(컬럼·기본값·bcrypt·비활성·부트스트랩 가드·unique·password 미노출·정리) · tsc ✅ · build ✅
- **보안 보완**: 운영(production) 미인증 요청이 role=ADMIN 고정세션으로 폴백되던 문제 → `UnauthorizedError(401)` 가드 추가(개발·테스트 동작 유지)

**Phase 11b 완료 (2026-07-16) — 로그인·비밀번호·사용자 생성·가드·화면 보호:**
- **화면**: `app/(auth)/login`(LoginForm, signIn·단일 실패문구) · `app/(auth)/change-password`(ChangePasswordForm, 최초변경 강제) · Topbar `components/auth/UserMenu`(로그아웃) · UserScreen 생성폼·임시비번 1회 표시(복사)
- **API**: `POST /api/users`(ADMIN, 임시비번 서버생성·해시만 저장·응답 1회) · `PATCH /api/users/me/password`(본인·현재비번 bcrypt 검증·mustChangePassword=false·passwordChangedAt·AuditLog) · `PATCH /api/users/[id]` 가드(`lib/userGuards`: 자기 상승·마지막 활성 ADMIN)
- **화면 접근 보호**: `(main)/layout` — 미로그인+production→/login, 최초변경→/change-password, 개발은 고정세션 폴백(11c 제거). 상단바 실세션(이름·부서·역할)
- **검증**: 단위 **99/99**(user-guards 9·password 7 신규) · `scripts/verify-phase11b.mjs` **24/24**(실로그인 흐름·임시비번 DB 전역 무저장·마지막 ADMIN 409·현재비번 400) · tsc ✅ · build ✅ · verify-phase11a 회귀 11/11
- **보안 증명**: 임시 비밀번호는 생성 응답 1회 외 DB(사용자·AuditLog diff)·로그 어디에도 없음(해시만 저장) — 전역 스캔 통과
- **11c 잔여**: 31개 API 전면 실세션 권한 강제 · `x-qcost-debug-role` 제거 · 전체 실측 재검증 · README/AGENTS 마감

**Phase 11c 완료 (2026-07-16) — 전면 권한 강제·우회 제거·문서 마감:**
- **공통 가드**: 31개 업무 API 전부 `getSession()`→`requireRole()`. 미인증 401 → mustChangePassword 403(`PASSWORD_CHANGE_REQUIRED`) → 역할 403 순. 스펙=구현 역할 일치(현행 매트릭스)
- **우회 제거**: `lib/session.ts`의 `debugRole()`·고정세션 폴백 삭제 → 미인증 환경 무관 401. 소스 `x-qcost-debug-role` **0건**(잔존은 verify-phase11c의 "무시됨" 네거티브 테스트뿐)
- **테넌트·부서**: 타 테넌트 id 404, EDITOR 타부서 쓰기 403, rates MANAGER조회·ADMIN쓰기·lookup EDITOR값만 — 실측
- **파일**: `lib/session.ts`·`lib/auth.ts`(Session.mustChangePassword)·`lib/errors.ts`(PASSWORD_CHANGE_REQUIRED)·`app/(main)/layout.tsx`(폴백 제거) / 신규 `scripts/_authHelper.mjs`(실로그인 헬퍼)·`verify-phase11c.mjs`·`verify-functional.mjs`
- **검증**: vitest **104/104** · `verify-phase11c` **37/37**(4역할 매트릭스·타부서·타테넌트·미인증·debug무시·게이팅) · `verify-phase11b` **25/25**(실로그인 재작성) · `verify-functional` **39/39**(삭제 phase5b/6/10/10a 업무 커버리지 승계: Import·대시보드/추이/PAF/리포트 실측·마스터 CRUD·마감/재오픈) · `verify-phase11a` 11/11 · tsc·build ✅
- **정리**: 개발 우회 의존 레거시 verify(5b·6·10·10a) 삭제(커버리지는 verify-functional·11c로 승계). 상주 v7 데이터(costEntry 49·rateItem 37) 불변

## 6. Phase 12 로드맵 (후보 — 요구사항·명세 확정 후 착수)

> Phase 0~11(핵심 로드맵) 완료. Phase 12는 유보·후속 항목의 공식화. 각 항목은 요구사항·API 명세 확정(승인) 후 착수.

| 후보 | 범위 | 문서 근거 | 우선도 |
|---|---|---|---|
| 12a 마스터 Export 정합 | rates/codes Export(권한·CONFIDENTIAL·AuditLog·왕복) | 확정 명세(2026-07-16) · 07_API명세 §4 | ✅ **완료** |
| 12b 다공장 지원 | 세션 `plantIds`·PlantPicker 다공장 전환·부서 배치 | 12_TechSpec F1(JWT `plantIds?`) · schema Plant 다건 | 높음(스키마 영향) |
| 12c 사용자 초대(이메일) | 초대 토큰·메일 발송·비활성화/재설정 흐름 | 11_API_Spec §1(초대) · Phase 11 결정 #2 후속 | 중간 |
| 12d 부문 확장 | 개발/생산/품질/구매/자재/설비 부문 활성화 | CLAUDE.md(부문 "대기" 씨앗·Department 확장) | 중간 |
| 12e 문서·배포 마감 | SUBCLAUDE·FinalInstruction·CLAUDE 인증 반영, README 운영 체크리스트, CI/배포 러너 | BuildPlan Phase 11 DoD 잔여 | ✅ 문서분 완료(본 커밋), CI/배포 러너는 후속 |

권장 착수 순서: **12a 완료 → 12b(다공장)** — 판매 확장성 직결·스키마 영향 큼 → 조기 결정 유리.

**Phase 12a 완료 (2026-07-16) — 마스터 Export:**
- **API**: `GET /api/rates/export`(ADMIN 전용·403 가드·2시트 기준표/공정별 용기단가·CONFIDENTIAL·AuditLog EXPORT/RateItem 파일명·건수만) · `GET /api/codes/export`(VIEWER·CONFIDENTIAL 없음·원본 컬럼)
- **파일**: `lib/export/masterExport.ts`(공통 tableSheet·buildRatesWorkbook·buildCodesWorkbook) · `lib/db/tenant.ts`(audit EXPORT) · RateScreen/CodeScreen Export 버튼
- **검증**: `tests/master-export`(8) · `scripts/verify-phase12a`(19: 권한 매트릭스·CONFIDENTIAL·2시트·AuditLog·Export→재Import 왕복 S6=23) · vitest 112 · 회귀 11a/b/c·functional green
- **비고(서식 한계)**: 현재 SheetJS 커뮤니티 `xlsx`는 셀 채움색(#1F4E79)·글꼴색·굵기·격자 미지원 — 구조(B2 시작)·숫자서식(#,##0.###)·CONFIDENTIAL 텍스트는 적용됨. 서식 의도는 `.s`로 보존, 향후 `xlsx-js-style` 도입 시 자동 반영(색상 시각화 필요 시 후속).

---
*변경이력: v1.0 (2026-07-14) 최초 작성. (2026-07-16) Phase 9 완료 반영 — 분석 4화면 파일경로 확정 + §5 진행 상태 추가. (2026-07-16) Phase 10 완료 반영 — 마스터/운영 5화면 파일경로 확정 + §5 Phase 10(10a·10b) 상태·검증·Phase 11 이관 항목 추가. (2026-07-16) Phase 11a 완료 반영 — 인증 기반 파일경로 확정 + §5 Phase 11a 상태·검증·보안 보완 추가. (2026-07-16) Phase 11b 완료 반영 — 로그인·비밀번호·사용자 생성 파일경로 확정(login·change-password 행 추가) + §5 Phase 11b 상태·검증·보안 증명 추가. (2026-07-16) Phase 11c 완료 반영 — 전면 권한 강제·우회 제거·verify-functional 승계 + §5 Phase 11c 상태·검증 추가(11a~11c 마감). (2026-07-16) Phase 11 DoD 마감 — §6 Phase 12 로드맵(12a~12e) 추가. (2026-07-16) Phase 12a 완료 반영 — rate/code Export 파일경로 확정 + §6 12a 완료·서식 한계 비고 추가.*
