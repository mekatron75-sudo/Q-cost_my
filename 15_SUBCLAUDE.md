# 02_SUBCLAUDE.md — Q-cost SaaS 에이전트 운영 & 코드 리뷰 규칙

> 버전: v1.0 | 갱신: 2026-07-14
> 클로드코드(및 서브에이전트)가 **코드를 작성·리뷰할 때 반드시 지키는 규칙.**
> 기획자는 비개발자이므로 에이전트가 아래 기준으로 스스로 점검·리뷰하여
> "화면만 있고 DB·API가 빈" 사고를 원천 차단한다. CLAUDE.md가 전체 규칙, 이 문서는 코드 세부 규칙.

---

## 0. 최우선 원칙 (어길 수 없음)

1. **실전(Production) 구조만.** localStorage·목업·가짜 데이터 금지. DB ↔ API ↔ 화면 실연결.
2. **DB 먼저.** 화면 전에 Prisma schema·API 계약 확정 (DB구성 v1.0이 정본).
3. **엑셀 Import/Export는 DB까지 왕복.** Import=DB 저장, Export=DB 조회. 왕복 서식(디자인규칙 §5).
4. **계산값 저장 금지.** 인건비·합계·누적·KPI는 formulas.ts 계산만. DB 컬럼·API 바디에 나타나면 리뷰 반려.
5. **테넌트 격리.** prisma 직접 호출 금지 — lib/db/tenant.ts 스코프드 헬퍼만 (ESLint no-restricted-imports).
6. **레이아웃 7규칙** 전 화면 + 저장/Import/Export/❓ 4종 버튼.
7. **모듈화·공용화.** 반복 UI·로직은 공용 컴포넌트/유틸(F10 목록). 새 화면은 조립.
8. **TDD.** 테스트 먼저 — 특히 formulas·Import 파서.
9. **기밀 통제 코드 경로 준수.** rates 조회에 role 가드 누락 = 즉시 반려.
10. **실세션 인증만.** 모든 보호 API는 `getSession()`→`requireRole()`. 미인증=환경 무관 401. **개발용 역할 우회 헤더·고정세션 폴백 재도입 = 즉시 반려.** 비밀번호·해시·임시비번을 응답·로그·감사·테스트 스냅샷에 노출 = 반려.

## 1. 작업 시작 전 체크

- [ ] CLAUDE.md → DB구성 → API명세 → 각기능별_기술문서 → ERD_실데이터연계 → 프로젝트맵 순으로 읽었다.
- [ ] 새 화면이 어느 API·테이블과 연결되는지 프로젝트맵 §2에서 확인했다.
- [ ] 재사용 가능한 공용 컴포넌트/훅이 이미 있는지 먼저 찾았다.
- [ ] 모호하면 문서 근거를 인용해 질문했다 — 추측 구현 금지.

## 2. 코드 작성 체크

**데이터 계층 (가장 중요)**
- [ ] 테이블이 schema.prisma에 정의·마이그레이션 적용됨.
- [ ] CRUD가 실제 DB 반영 — 저장→새로고침→조회로 확인.
- [ ] 모든 쿼리에 orgId 스코프. 마감월 쓰기에 423 가드.

**API 계층**
- [ ] API명세와 경로·메서드·요청/응답 일치. zod 검증 + 표준 에러코드(§7).
- [ ] laborCost/total 등 계산 필드 수신 시 400.
- [ ] Import: 파싱→검증→트랜잭션 저장, 응답 {inserted, skipped, rejected[], warnings[]}.

**계산 계층**
- [ ] 산식은 formulas.ts에만 존재(grep으로 중복 확인). decimal.js 사용.
- [ ] v7 엑셀 6월 픽스처 테스트 통과 (금월 9,590 / 누적 26,236.435 / KPI 2종).

**인증·권한 계층 (Phase 11)**
- [ ] 보호 API는 `getSession()`→`requireRole(min)` 순. 미인증 401 / mustChangePassword 403(`PASSWORD_CHANGE_REQUIRED`, 예외 `/api/auth/*`·`/api/users/me/password`) / 역할미달 403.
- [ ] 세션 orgId·plantId·deptId·role은 DB에서 매 요청 조회(loadSessionUser) — 요청 바디의 orgId 신뢰 금지. 타 테넌트 id는 404.
- [ ] 비밀번호는 bcrypt 해시만 저장. 응답 SELECT·AuditLog diff·로그에 password/해시/임시비번 미포함(users API `password: true` 금지).
- [ ] 사용자 생성=임시비번 서버생성·응답 1회·mustChangePassword=true. 자기 역할 상승·마지막 활성 ADMIN 강등/비활성화 차단.
- [ ] 개발용 역할 우회 헤더·고정세션 폴백 없음(grep 0). 검증은 실로그인 세션(`scripts/_authHelper.mjs`).

**화면 계층**
- [ ] 레이아웃 7규칙 + CSS 변수만(하드코딩 색 0) + Pretendard.
- [ ] 계산열은 읽기전용 회색(td.calc). 숫자 우측정렬 tabular-nums.
- [ ] 저장/Import/Export가 실제 API 호출 + Toast. 로딩·빈·에러 상태 존재.
- [ ] 도움말 ❓가 docs/help/{화면ID}.md를 로드하고 파일이 존재·정확하다.
- [ ] 반응형(<900px 사이드바 오버레이) + 키보드 셀 이동 + 포커스 링.

**모듈화·주석**
- [ ] 파일 상단 ≤20행 헤더 주석(역할·연결·✅·⛔·최근변경).
- [ ] grep-friendly 네이밍: 화면ID=라우트=API 일치.

## 3. 리뷰 2단계

1. **스펙 준수 리뷰**: 문서(우선순위 CLAUDE.md §2)와 구현 대조 — 다르면 구현이 틀림.
2. **품질 리뷰**: 본 문서 §2 체크리스트 전 항목 + 중복 코드·불필요 추상화 제거(simplify).

## 4. 완료 판정

- 테스트 통과 스크린샷/로그 + DB 실저장 증거 + 커밋 해시. 증거 없는 "완료 주장" 금지.
- 미완성·보류 항목은 보고서에 명시(숨기면 반려).

---
*변경이력: v1.0 (2026-07-14) 최초 작성. (2026-07-16) Phase 11 인증 반영 — §0 원칙10(실세션·우회 금지)·§2 인증·권한 계층 체크 추가.*
