# API명세_v1.0.md — 품질비용(Q-cost) 관리 SaaS

> 버전: v1.0 | 갱신: 2026-07-14 | 근거: DB구성 v1.0 (스키마 정본) + ERD_실데이터연계 v1.0
> Next.js App Router Route Handler(`app/api/**/route.ts`). 모든 응답 `{ ok, data | error }` 포맷.
> 전 엔드포인트 세션 필수(NextAuth). orgId는 세션에서 주입 — 요청 바디의 orgId 무시(테넌트 격리).

---

## 0. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 인증 | NextAuth Credentials(email/password). 미인증 401 |
| 권한 | ADMIN > MANAGER > EDITOR > VIEWER. 표의 최소 역할 미달 시 403 |
| 마감 잠금 | 대상 yearMonth가 MonthClose에 있으면 쓰기 **423 LOCKED** |
| 검증 | zod 스키마. 실패 400 + 필드별 메시지 |
| 계산값 | 인건비·합계·누적·KPI는 GET 시 formulas.ts 계산 — 절대 저장 안 함 |
| 단위 | 금액 전부 천원(number), 날짜 `YYYY-MM-DD`, 연월 `YYYY-MM` |

## 1. 인증·조직 (org / user 화면)

| 메서드 | 경로 | 최소 역할 | 설명 |
|---|---|---|---|
| POST | /api/auth/[...nextauth] | — | 로그인/세션 |
| GET·POST | /api/plants | GET:VIEWER / POST:ADMIN | 공장 목록·생성 |
| PATCH·DELETE | /api/plants/[id] | ADMIN | 수정·삭제(하위 데이터 있으면 409) |
| GET·POST | /api/departments | GET:VIEWER / POST:ADMIN | 부서 목록·생성 |
| PATCH·DELETE | /api/departments/[id] | ADMIN | 〃 |
| GET·POST | /api/users | ADMIN | 사용자 목록·초대(임시비밀번호) |
| PATCH | /api/users/[id] | ADMIN(본인 프로필은 본인) | 역할·부서·활성 변경 |

## 2. 비용 원장 (cost 화면 — 핵심)

| 메서드 | 경로 | 역할 | 설명 |
|---|---|---|---|
| GET | /api/cost-entries?plantId&yearMonth&deptId&category&codeId&q | VIEWER | 필터 조회. 응답 행에 `laborCost`·`total` **계산 포함**, 하단 합계 별도 `summary` |
| POST | /api/cost-entries | EDITOR | 단건 생성. EDITOR는 **자기 부서만**(deptId≠소속 403). 마감월 423 |
| PATCH | /api/cost-entries/[id] | EDITOR(자기 부서) / MANAGER(전체) | 부분 수정 |
| DELETE | /api/cost-entries/[id] | 〃 | 삭제 + AuditLog |
| POST | /api/cost-entries/import | EDITOR | **엑셀 Import.** multipart(xlsx)+plantId+year. ERD_실데이터연계 §2 규칙으로 파싱→검증→트랜잭션 저장. 응답 `{inserted, skipped, rejected:[{sheet,row,reason}], warnings}` |
| GET | /api/cost-entries/export?plantId&yearMonth&deptId | VIEWER | DB 조회→xlsx 스트림. 디자인규칙 §5 서식, 파일명 `품질비용_{YYYYMM}_{부서|전체}.xlsx` |

POST/PATCH 바디(요약): `{ plantId, deptId, codeId, occurredOn, detail, hours?, headcount?, rate?, materialCost?, outsourceCost?, travelCost?, feeCost?, disposalCost?, etcCost? }` — laborCost·total 필드가 오면 400.

## 3. 매출·목표 (sales / target 화면)

| 메서드 | 경로 | 역할 | 설명 |
|---|---|---|---|
| GET | /api/sales?plantId&year | VIEWER | 12개월 배열 + 누적·전월대비 계산 포함 |
| PUT | /api/sales | MANAGER | 월 단위 upsert `[{month, amount}]`. 마감월 423 |
| POST | /api/sales/import | MANAGER | 매출_입력 시트 Import (§3 규칙) |
| GET | /api/sales/export?plantId&year | VIEWER | xlsx |
| GET | /api/targets?plantId&year | VIEWER | 목표 + 분류별 목표금액(계산) |
| PUT | /api/targets | ADMIN | `{year, targetSales, ratioA, ratioP, ratioIF, ratioEF}` 비율합≠1% 경고(저장은 허용) |

## 4. 마스터 (code / rate 화면)

| 메서드 | 경로 | 역할 | 설명 |
|---|---|---|---|
| GET | /api/codes | VIEWER | 34코드+커스텀. category·cycle 포함 |
| POST·PATCH·DELETE | /api/codes(/[id]) | ADMIN | 사용 중 코드 삭제 409 → active=false 권장 |
| GET | /api/rates?plantId | **MANAGER** | 기밀 — VIEWER/EDITOR 403. 응답에 confidential 배너 플래그 |
| PUT | /api/rates | ADMIN | 코드 단위 upsert |
| POST | /api/rates/import | ADMIN | 임률_단가표 시트 Import (§5 규칙) |

※ cost 화면의 임률 자동채움: `GET /api/rates/lookup?kind=tech|mgmt` 는 EDITOR 허용하되 **값만 반환·목록 불가**(S6/S7 한정).

## 5. 대시보드·분석 (home / trend / dept / paf / report — 전부 GET 계산)

| 경로 | 역할 | 응답(요약) |
|---|---|---|
| GET /api/dashboard?plantId&yearMonth | VIEWER | `{ month:{A,P,IF,EF,total,ratio%}, cumulative:{…}, target:{amounts,ratios}, byDept:[{dept,A,P,IF,EF,total}], kpi:{failureRatio, totalRatio, achievement}, trend:[12개월] }` — 엑셀 DASHBOARD 1:1 |
| GET /api/trend?plantId&year | VIEWER | 월×분류 매트릭스 + 합계 (월별추이 시트 1:1) |
| GET /api/analytics/dept?plantId&yearMonth&mode=month\|cum | VIEWER | 부서×분류 집계 |
| GET /api/analytics/paf?plantId&year | VIEWER | 예방+평가 vs 실패 구조비, 월별 스택 |
| GET /api/report/monthly?plantId&yearMonth | MANAGER | 월간 리포트 데이터(대시보드+상위 비용 건 Top10+전월비) |
| GET /api/report/monthly/export | MANAGER | 리포트 xlsx (DASHBOARD·월별추이·건별 3시트) |

## 6. 월마감 (close 화면)

| 메서드 | 경로 | 역할 | 설명 |
|---|---|---|---|
| GET | /api/close?plantId&year | MANAGER | 월별 마감 상태 12행 |
| POST | /api/close | MANAGER | `{plantId, yearMonth}` 마감. 스냅샷은 저장하지 않음(원장 불변이므로) — AuditLog 기록 |
| DELETE | /api/close/[yearMonth]?plantId | **ADMIN** | 재오픈 + AuditLog |

## 7. 에러 코드 표준

| HTTP | error.code | 상황 |
|---|---|---|
| 400 | VALIDATION | zod 실패 / 계산필드 전송 |
| 401 | UNAUTHORIZED | 세션 없음 |
| 403 | FORBIDDEN | 역할 미달 / 타부서 쓰기 / 기밀 접근 |
| 404 | NOT_FOUND | id 없음 / 타 테넌트 id |
| 409 | CONFLICT | unique 충돌 / 사용 중 마스터 삭제 |
| 423 | MONTH_LOCKED | 마감월 쓰기 |
| 422 | IMPORT_REJECTED | Import 전체 실패(파일 형식 등). 부분 실패는 200 + rejected[] |

---
*변경이력: v1.0 (2026-07-14) 최초 작성 — 13화면 전 기능 커버.*
