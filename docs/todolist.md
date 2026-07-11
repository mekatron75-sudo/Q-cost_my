# todolist.md — KPI Board 개발 체크리스트

> CLAUDE.md "개발 순서" 기준. 각 단계 완료 시 체크 + 커밋 + 이 파일 갱신.
> 검증 기준(SSoT): SS_Y2021+SS_Y2022 Import → 1,033행(499/534), 총매출 $4,268,483, 영업이익 $1,037,201, 이익률 24.3%

## 진행 상태 범례
- [ ] 대기 / [~] 진행 중 / [x] 완료 / [!] 차단(사유 명기)

---

## 0. 프로젝트 준비
- [x] GitHub 원격 연결 (https://github.com/shs3647-lgtm/kpimanagement) + 기획 문서 초기 커밋
- [x] 개발 환경 확인 (Node 24 / npm 11 / PostgreSQL 16 로컬 실행 중)
- [ ] Next.js(App Router)+TypeScript+Tailwind 스캐폴드, 의존성 설치(prisma, xlsx, chart.js, zod, vitest)
- [ ] `.env`(DATABASE_URL) + `.env.example` / `kpi_board` DB 생성
- [!] data/SS_Y2021.xlsx, SS_Y2022.xlsx 확보 — **원본 엑셀 파일이 프로젝트에 없음. 사용자 제공 필요.**
      (실측 검증 테스트는 파일 존재 시 실행, 없으면 skip 처리로 작성)

## 1. DB — prisma/schema.prisma + 마이그레이션 + seed
- [ ] schema.prisma 작성 (DB구성.md §3 그대로 — 임의 변경 금지)
- [ ] `prisma migrate dev` 초기 마이그레이션
- [ ] seed.ts: Company(1, (주)데모전자) / Department 7건(SALES만 active) / Setting(theme=blue)
- [ ] 커밋: `feat: S1 Prisma 스키마+마이그레이션+시드`

## 2. lib — calc / excel / agg + 단위 테스트 (TDD: 테스트 먼저)
- [ ] __tests__/calc.test.ts → lib/calc.ts (revenue=qty×unitPrice×(1-discountRate), profit=revenue-cogs, 1% 차이 검증, 소수2자리)
- [ ] __tests__/excel.test.ts → lib/excel.ts (수식 캐시값 우선, 날짜 serial/문자열 파싱, 할인율 0~1 정규화)
- [ ] lib/prisma.ts (싱글턴), lib/agg.ts (대시보드 집계), lib/theme.ts (테마 3종)
- [ ] 커밋: `feat: S2 계산·엑셀·집계 lib + 단위 테스트`

## 3. API 라우트 (API명세.md 8종, 테스트 통과)
- [ ] POST /api/import — SheetJS 파싱→행 검증→upsert(companyId_orderId) 500행 배치 트랜잭션→ImportLog
- [ ] GET /api/dashboard — KPI/월별/지역/분류/TOP8/채널/담당자/버블 (필터: year/region/category)
- [ ] GET·POST /api/records, PUT·DELETE /api/records/[id] (수정 시 revenue·profit 서버 재계산)
- [ ] GET /api/export — DB 조회→xlsx (표준 15컬럼 한글명 + extraFields 복원, filename* UTF-8)
- [ ] GET /api/meta — years/regions/categories/departments(배지 건수)
- [ ] GET·POST /api/mapping-profiles, GET·PUT /api/settings
- [ ] __tests__/import.test.ts (F1 ①~⑥) / dashboard.test.ts (실측치) / export.test.ts (왕복 무결성)
- [ ] 커밋: `feat: S3 API 라우트 8종 + 통합 테스트`

## 4. 레이아웃 프레임
- [ ] styles/globals.css — CSS 변수 테마 3종(:root + data-theme), 레이아웃 7규칙, Pretendard
- [ ] app/layout.tsx — 테마 SSR 반영(FOUC 방지), Topbar(52px)+Sidebar(220px) 프레임
- [ ] components/layout/ Topbar·Sidebar(부문 배지=meta API)·ActionBar(저장/Import/Export+필터+테마)
- [ ] 커밋: `feat: S4 레이아웃 프레임(Topbar/Sidebar/ActionBar/테마 3종)`

## 5. 화면 1 — 영업·매출 대시보드 `/`
- [ ] KpiCard ×4 (총매출/영업이익/이익률/거래건수, 전년 대비 %)
- [ ] ChartCard: 월별 콤보 / 지역 도넛 / 분류 막대 / TOP8 가로막대 / 채널 누적막대 / 담당자 TOP10 / 버블
- [ ] 하단 미리보기 테이블(20행) + ImportZone(테이블 바로 위) — 초기 진입 시 skeleton/빈 상태 placeholder
- [ ] 필터(연도/지역/분류) 변경 시 전체 재조회
- [ ] 커밋: `feat: S5 화면1 대시보드`

## 6. 화면 3 — Import 컬럼 매핑 모달 (F1)
- [ ] components/import/MappingModal.tsx — 3단계(파일→매핑→실행), 자동매핑(이름 일치), 필수 4필드 미매핑 시 저장 비활성
- [ ] 미리보기 5행, 커스텀 컬럼(__extra__)/제외(__skip__), 매핑 프로필 저장/자동 제안(80% 일치)
- [ ] 결과 요약(신규/갱신/실패+사유) → 대시보드·배지 갱신
- [ ] 커밋: `feat: S6 F1 엑셀 Import 매핑 모달`

## 7. 화면 2 — 데이터 관리 `/records` + Export
- [ ] DataTable — 엑셀형 컴팩트(패딩3×8/격자/sticky/tabular-nums), 컬럼 리사이즈 70~130%, extraFields 동적 컬럼(✱)
- [ ] 서버 페이지네이션(100행)/검색/정렬, 인라인 수정(PUT 재계산 반영), 체크 삭제(확인 모달)
- [ ] Export 버튼 — 현재 필터 반영 다운로드
- [ ] 커밋: `feat: S7 화면2 데이터 관리 + Export`

## 8. 화면 4·5 골격
- [ ] /overview — 부문 카드 그리드(영업·매출만 활성, 6개 부문 "데이터 대기")
- [ ] /settings — 회사명/기본 테마/부문 목록(읽기 전용)
- [ ] 커밋: `feat: S8 종합/설정 화면 골격`

## 9. 전체 검증 + 마무리
- [ ] SS_Y2021/SS_Y2022 실제 Import 검증 (1,033행 / $4,268,483 / $1,037,201 / 재Import 멱등)
- [ ] Export→재Import 왕복 무결성
- [ ] 전체 테스트 통과 + 빌드(`next build`) 성공
- [ ] README_실행방법.md / AGENT.md / 프로젝트맵.md 작성
- [ ] 커밋: `feat: S9 전체 검증 및 문서화` + git status clean 확인
