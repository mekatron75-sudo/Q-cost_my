# CLAUDE.md — KPI Board 프로젝트 상시 규칙 (Claude Code용)

> 이 파일은 프로젝트 루트에 두고, Claude Code가 모든 작업에서 항상 따른다.

## 프로젝트 개요

엑셀 Import 시 성과 대시보드가 자동 생성되는 **기업 판매용** 성과지표 관리 앱.
1차 범위: **영업·매출 부문만**. 다른 부문(개발/생산/품질/구매/자재/설비)은 사이드바 "대기" 표시 + Department 확장 씨앗만.

## 문서 우선순위 (충돌 시 위가 이김)

1. DB구성.md (★최우선 — 스키마 임의 변경 금지, 변경 필요 시 사용자 승인)
2. API명세.md
3. 화면정의서.md / wireframe정의서.md / 디자인규칙.md
4. 각기능별_기술문서.md / 앱파일구성.md
5. 기획화면_v3.html (시각 참고용 — 코드·데이터 이식 금지)

## 절대 원칙 (위반 금지)

1. **localStorage·목업데이터·하드코딩 집계값 금지.** 모든 데이터는 PostgreSQL→API→화면.
2. **DB 스키마·API 계약 확정 후 화면 개발.** 스키마 변경은 마이그레이션+문서 갱신 동반.
3. **엑셀 Import는 DB 저장까지, Export는 DB 조회로.** (SheetJS)
4. 모든 화면에 액션바(저장/Import/Export). **Import 존은 데이터 테이블 바로 위 배치.**
5. **레이아웃 7규칙**(디자인규칙.md) 전 화면 적용. 색은 CSS 변수만(테마 3종 전환).
6. **수식 셀 방어**: 매출액·영업이익은 lib/calc.ts에서 항상 재계산 검증(캐시값 없거나 1% 이상 차이 시 재계산값).
7. **upsert 키 = (companyId, orderId).** 재Import 멱등성 유지.
8. companyId=1 고정이지만 모든 쿼리에 companyId 조건 포함(멀티테넌트 대비).

## 인증·권한 (Phase 11 반영, 위반 금지)

- **실세션 인증만.** NextAuth Credentials + bcrypt. 보호 API는 `getSession()`→`requireRole(min)`. 미인증=환경 무관 **401**. `x-qcost-debug-role` 등 개발용 역할 우회 헤더·고정세션 폴백 **재도입 금지**(제거됨, grep 0).
- **RBAC.** ADMIN>MANAGER>EDITOR>VIEWER. rates 기밀=MANAGER+ 조회·ADMIN 쓰기·lookup EDITOR 값만. EDITOR cost 쓰기는 세션 deptId 일치만(타 부서 403). 타 테넌트 id는 404.
- **최초 비밀번호 변경 게이팅.** `mustChangePassword=true` 사용자는 보호 API **403 `PASSWORD_CHANGE_REQUIRED`**(예외 `/api/auth/*`·`/api/users/me/password`).
- **비밀번호 취급.** bcrypt 해시만 저장. password/해시/임시비번을 API 응답·로그·AuditLog diff·테스트 스냅샷에 노출 금지(users API `password: true` 금지).
- **초기 ADMIN.** seed 하드코딩 금지 → `scripts/bootstrap-admin.mjs`(1회성, 활성 ADMIN 존재 시 거부, 비밀번호 미출력).
- **검증.** 인증·권한은 실로그인 세션(`scripts/_authHelper.mjs`)으로만 검증.

## 품질 규칙

- TDD: __tests__의 실측 검증(1,033행 / $4,268,483 / $1,037,201)을 먼저 작성 후 구현
- 모든 파일 상단 20줄 헤더 주석: 역할 / 연결(어느 API·DB·화면과) / ✅할것 / ⛔말것 / 최근변경
- 공용 컴포넌트 재사용(DataTable, ImportZone, KpiCard, ChartCard), grep 친화적 명명
- 반응형 3단(1280/768), 테이블 컬럼 드래그 리사이즈 70~130%
- 단계 완료마다 GitHub 커밋(메시지: `feat: F1 엑셀 Import upsert 구현` 형식)
- 프로젝트맵.md에 화면→API→DB 연결을 개발하며 갱신

## 개발 순서

1. `prisma/schema.prisma` + 마이그레이션 + seed → 2. lib(calc/excel/agg) + 테스트
3. API 라우트(테스트 통과) → 4. 레이아웃 프레임(Topbar/Sidebar/ActionBar/테마)
5. 화면1 대시보드 → 6. Import 매핑 모달(F1) → 7. 화면2 데이터 관리 + Export
8. 화면4·5 골격 → 9. 전체 검증(§TDD 실측치) + README_실행방법.md + AGENT.md + 커밋
10. 인증·RBAC(NextAuth·requireRole·mustChange 게이팅) + 초기 ADMIN 부트스트랩 → 실세션 검증

## 보조 도구 타이밍

- 새 기능 시작 전: Superpowers(/superpowers:brainstorm → write-plan)
- 1차 개발 후·새 화면 추가 전: Understand-Anything(/understand → dashboard)

---

# 최종 지시문 (Claude Code에 처음 붙여넣는 문장)

```
이 폴더의 CLAUDE.md와 docs(DB구성/API명세/화면정의서/wireframe정의서/디자인규칙/
각기능별_기술문서/앱파일구성)를 모두 읽고, CLAUDE.md의 "개발 순서" 1번부터 시작해줘.
각 단계 완료 시 테스트 결과와 함께 보고하고 커밋해줘.
data/ 폴더의 SS_Y2021.xlsx, SS_Y2022.xlsx로 Import를 검증해줘.
```
