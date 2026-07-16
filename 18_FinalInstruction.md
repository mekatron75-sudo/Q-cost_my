# 최종지시문 — 품질비용(Q-cost) 관리 SaaS (Claude Code에 처음 붙여넣는 문장)

> 버전: v1.0 | 갱신: 2026-07-14 | 전제: 프로젝트 폴더에 아래 문서가 모두 배치된 상태

## 0. 착수 전 폴더 준비 (사람이 할 일)

```
qcost-app/
├─ CLAUDE.md  AGENTS.md  02_SUBCLAUDE.md  README_실행방법.md
├─ docs/
│  ├─ DB구성_v1.0_확정판.md   ★최우선
│  ├─ ERD.md                  (mermaid 정본)
│  ├─ ERD_실데이터연계.md      (v7 엑셀 실측 매핑 — Import 코드의 근거)
│  ├─ API명세_v1.0.md
│  ├─ 각기능별_기술문서_v1.0.md
│  ├─ 앱파일구성_프로젝트맵_v1.0.md
│  ├─ PRD_제품기획서.md  wireframe정의서.md  화면정의서.md  디자인규칙.md  CSS가이드.md
├─ data/
│  └─ 20260709_MEGC_품질비용관리_Q-cost_v7__당진공장6월정리본_-_v1.xlsx  (검증 픽스처)
└─ 기획화면/ 기획화면_qcost_v1.html          (시각 참고 전용)
```

## 1. Claude Code에 붙여넣을 지시문 (복사용)

```
이 폴더의 CLAUDE.md와 docs/ 안의 모든 문서(DB구성 v1.0, ERD, ERD_실데이터연계,
API명세, 각기능별_기술문서, 앱파일구성_프로젝트맵)를 전부 읽고,
읽은 내용의 핵심(테이블 수 11, 화면 수 13, 절대 원칙, 개발 순서)을 요약해서
나한테 확인받은 뒤에 작업을 시작해라.

확인받으면 CLAUDE.md §6 개발 순서 1번부터 진행한다:
1) prisma/schema.prisma (DB구성 v1.0 그대로) + 마이그레이션 + 시드(표준 34코드만) + docs/ERD.md 갱신
2) lib/calc/formulas.ts — tests/formulas.test.ts를 먼저 작성(TDD).
   특히 인건비=시간×인원×임률(null→0), KPI 분모=목표 누적매출,
   v7 엑셀 6월 실측값(금월 9,590 / 누적 26,236.435 / KPI 0.0605%·0.1373%)을 테스트로 고정.
3) Import 파서 — docs/ERD_실데이터연계.md §2~5 실측 규칙 그대로
   (발생일 빈 행 SKIP, Code 우선, L·S 계산열 검증만, 연간합계 행 SKIP).
   tests/import-v7.test.ts로 §6 검증 게이트 통과.
4) 이후 API → 레이아웃 프레임(AppFrame) → 화면(home→cost→sales→…) 순서.

[절대 원칙 — 어기면 중단]
- localStorage·목업·하드코딩 집계값 금지. PostgreSQL→API→화면 실연결만.
- 스키마 임의 변경 금지. 변경 필요 시 나에게 승인받고 docs/ERD.md 동반 갱신.
- 산식은 lib/calc/formulas.ts 한 곳만. 계산값(인건비·합계·누적·KPI)은 저장하지 않는다.
- 모든 쿼리는 orgId 테넌트 스코프(lib/db/tenant.ts 경유만). rates는 role 가드 필수.
- 빈 DB + 엑셀 Import로 시작. 더미 seed 생성 금지(표준 34코드 제외).
- 인증은 실세션(NextAuth Credentials + bcrypt)만. 보호 API는 getSession()→requireRole(). 미인증 401 · mustChangePassword 403 · 역할 403. 개발용 역할 우회 헤더·고정세션 폴백 금지. 초기 ADMIN은 seed 하드코딩 금지 → 1회성 부트스트랩 CLI. 비밀번호·해시·임시비번은 응답·로그·감사·테스트에 남기지 않는다.

각 단계 완료 시: 테스트 통과 증거 + 실제 DB 저장 확인(저장→새로고침→조회) +
GitHub 커밋 + 프로젝트맵.md 파일경로 열 갱신 후 보고해라.
보고는 비개발자가 이해할 쉬운 말로, 미완성은 숨기지 말 것.
```

## 2. 단계별 확인 포인트 (사람이 체크)

| 단계 | 확인할 것 |
|---|---|
| 1 schema | docs/ERD.md가 함께 갱신됐는지, 테이블 수가 DB구성 v1.0과 같은지(11개) |
| 2 산식 | 테스트 결과에 6월 픽스처(9,590 / 26,236.435 / KPI 2종)가 통과로 나오는지 |
| 3 Import | v7 엑셀 Import 후 새로고침해도 데이터가 남는지, 반려 사유가 이해되는지 |
| 4 화면 | home 대시보드 수치 = 엑셀 DASHBOARD와 소수점까지 일치하는지 |
| 5 권한 | VIEWER 계정으로 임률 화면 403, EDITOR로 타부서 행 편집 불가인지 |
| 6 인증 | 미로그인 시 /login 리다이렉트·보호 API 401. 초기 ADMIN은 bootstrap-admin.mjs로 1회 생성(활성 ADMIN 존재 시 거부) |
| 7 최초변경 | 임시 비밀번호 로그인 → /change-password 강제 → 변경 후 접근. 미변경 상태 보호 API 403(PASSWORD_CHANGE_REQUIRED) |

---
*변경이력: v1.0 (2026-07-14) 최초 작성. (2026-07-16) Phase 11 인증 반영 — 절대원칙에 실세션·RBAC·부트스트랩 추가, 확인표 6·7행(인증·최초변경) 추가.*
