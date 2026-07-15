# 각기능별_기술문서_v1.0.md — 품질비용(Q-cost) 관리 SaaS

> 버전: v1.0 | 갱신: 2026-07-14 | 근거: DB구성 v1.0 + API명세 v1.0 + ERD_실데이터연계 v1.0
> 기능 F1~F10의 동작·검증·예외·트랜잭션 규칙. 구현이 이 문서와 다르면 구현이 틀린 것.

---

## F1. 인증·테넌트 격리

- NextAuth Credentials + bcrypt. 세션 JWT에 `{userId, orgId, plantIds?, deptId, role}`.
- **모든 Prisma 쿼리는 `where: { orgId }` 강제** — `lib/db/tenant.ts`의 스코프드 헬퍼만 사용, 원시 prisma 직접 호출 금지(ESLint 규칙).
- 타 테넌트 id 접근 → 존재해도 404(존재 노출 금지).

## F2. Q-cost 건별 입력 (cost 화면)

- 행 생성 기본값: 발생일=오늘, 부서=로그인 사용자 소속, 임률=Code의 담당 성격 따라 수동(자동채움 버튼: 기술직 S6 / 관리직 S7 — F7 lookup).
- 분류(E) 표시는 항상 `code.category`에서 파생 — 별도 선택 UI 없음. Code 선택 시 항목명·산출식 툴팁 표시.
- 인건비·합계 셀은 **읽기전용 계산 표시**(회색). 입력 즉시 클라이언트 미리계산, 저장 후 서버 계산값으로 확정.
- 검증: 발생일 필수, Code 필수, 음수 금액 400, hours/headcount/rate는 셋 다 있거나 셋 다 비우기 권장(하나만 있으면 경고 배지).
- EDITOR 부서 제한: 타 부서 행 편집 시도 → 셀 비활성 + 403 토스트.

## F3. 엑셀 Import (cost) — 트랜잭션 필수

```
파싱(SheetJS, data_only 값) → 시트 6종 자동 인식(제목행 "…팀 품질비용 입력")
→ 행별 검증(ERD_실데이터연계 §2) → 전 유효행 단일 트랜잭션 INSERT
→ 마감월 포함 행 존재 시: 해당 행만 rejected(MONTH_LOCKED), 나머지 진행
→ 응답 {inserted, skipped, rejected[], warnings[]} → 화면 결과 패널(반려 행 다운로드)
```
- 중복 정책: 동일 (plantId, deptId, occurredOn, codeId, detail, 금액합) 완전일치 행 재Import 시 `DUPLICATE` 경고 후 기본 SKIP(옵션: 강제 추가).
- L/S 검증 불일치는 저장하되 warnings에 시트·행·차액 기록.
- 실패 시 전체 롤백 조건: 파일 형식 오류·시트 미인식(422). 행 단위 실패는 부분 성공.

## F4. 엑셀 Export — 왕복 서식

- `lib/excel.ts` `styleSheet(ws, config)` 단일 구현(디자인규칙 §5): B2 제목, 4행 헤더(#1F4E79 흰글씨), thin 격자+medium 외곽, 숫자 `#,##0.###`, 날짜 `yyyy-mm-dd`.
- cost Export는 엑셀 원본과 동일한 B~S 19열 헤더 문자열 **글자 그대로** 재현 → 그대로 재Import 가능.
- 인건비(L)·합계(S)열은 계산값을 **값으로** 기록(수식 없음).

## F5. 대시보드 계산 (home) — 정본 산식

`GET /api/dashboard` 1회 호출로 화면 전체 구성. 계산은 전부 `lib/calc/formulas.ts`:

```
entryLabor(e)  = (e.hours ?? 0) × (e.headcount ?? 0) × (e.rate ?? 0)
entryTotal(e)  = entryLabor + material + outsource + travel + fee + disposal + etc
monthSum(ym, cat) = Σ entryTotal where yearMonth=ym AND code.category=cat
cumSum(ym, cat)   = Σ entryTotal where yearMonth ≤ ym(같은 해) AND category=cat
targetAmount(cat) = target.targetSales × target.ratio[cat]
cumSales(ym)      = Σ sales.amount (1월~ym월)
failureRatio  = (cumIF + cumEF) ÷ target.targetSales × 100   // 분모=목표 누적매출 (엑셀 검증)
totalRatio    = cumTotal ÷ target.targetSales × 100
achievement   = totalRatio ≤ 목표총비율(1%)×100 ? 100 : (1 ÷ totalRatio) × 100  // §확정대상
```
- 단위: 천원, 비율은 % 숫자. Decimal 연산은 decimal.js — 부동소수 금지.
- 검증 픽스처: ERD_실데이터연계 §6의 6월 실측값과 소수점 일치 테스트 필수(TDD 1순위).

## F6. 월별추이·부서별·PAF 분석

- trend: 1~12월 × (A,P,IF,EF,합계) 매트릭스 — 데이터 없는 달은 0(엑셀과 동일).
- dept: 부서×분류 피벗, mode=month(금월)|cum(누적). 합계 행·열 서버 계산.
- paf: (P+A) vs (IF+EF) 구조비 + 월별 스택 — "예방·평가 투자 ↑ ⇒ 실패비용 ↓" 인사이트 지표 `failureShare = (IF+EF)/total`.

## F7. 임률·단가 기밀 통제 (rate)

- GET /api/rates: MANAGER 이상. 화면 상단 고정 배너 "Confidential — 사내 보안 준수".
- EDITOR용 lookup: S6/S7 값 단건만 반환(코드 지정 필수, 목록 API 없음). AuditLog에 lookup 기록하지 않음(과다), rate 화면 열람은 기록.
- Export: rate 화면 Export는 ADMIN만, 파일에 "CONFIDENTIAL" 헤더 행 포함.

## F8. 월마감 (close)

- 마감 시점 검사 없음(빈 달도 마감 가능) — 단 매출 0 + 비용 존재 시 경고 확인 모달.
- 마감 후: cost·sales의 해당 yearMonth 쓰기 전부 423. Import는 F3처럼 행 단위 반려.
- 재오픈: ADMIN, 사유 텍스트 필수 → AuditLog.diff에 저장.

## F9. 감사로그 (AuditLog)

- 기록 대상: CostEntry·MonthlySales·AnnualTarget·RateItem·QcostCode의 C/U/D, Import(파일명·건수), CLOSE/REOPEN, rate 화면 열람.
- diff: `{before, after}` 최소 필드만. 조회 화면은 v1 제외(DB 직접 확인) — 단 기록은 v1부터.

## F10. 공용 컴포넌트 (재사용 강제)

| 컴포넌트/훅 | 역할 |
|---|---|
| `<AppFrame>` | TopBar+Sidebar+ActionBar 조립 (레이아웃 7규칙) |
| `<CompactTable>` | sticky 헤더·격자·인라인 편집·합계행·컬럼 리사이즈 |
| `<KpiCard>` `<KpiStrip>` | 대시보드·분석 공용 |
| `<MonthPicker>` `<PlantPicker>` | 전 화면 공용 필터 |
| `useExcelImport` / `useExcelExport` | F3·F4 래핑 — 화면별 config만 주입 |
| `<ImportResultPanel>` | inserted/rejected/warnings 표준 표시 |
| `<ConfidentialBanner>` | rate 화면 |

---
*변경이력: v1.0 (2026-07-14) 최초 작성.*
