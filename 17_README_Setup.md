# README_실행방법.md — 품질비용(Q-cost) 관리 SaaS

> 버전: v1.0 | 갱신: 2026-07-14 | 대상: 비개발자 포함 누구나 이 순서대로 하면 실행된다.

---

## 1. 필요한 것

| 도구 | 버전 | 확인 명령 |
|---|---|---|
| Node.js | 20 LTS 이상 | `node -v` |
| PostgreSQL | 15 이상 (로컬 또는 Supabase/Neon) | `psql --version` |
| Git | 최신 | `git -v` |

## 2. 설치

```bash
git clone <저장소주소> qcost-app
cd qcost-app
npm install
```

## 3. DB 연결 + 인증 비밀키 (.env)

프로젝트 루트에 `.env` 파일 생성(값은 각자 채운다 — 실제 비밀값은 커밋 금지). 변수명·설명은 `.env.example` 참고:

```env
DATABASE_URL="postgresql://사용자:비밀번호@localhost:5432/qcost"
NEXTAUTH_URL="http://localhost:3000"   # 앱 기준 URL(dev 포트 변경 시 맞춤)
NEXTAUTH_SECRET="..."                   # JWT 서명 비밀키(아래 명령으로 생성해 붙여넣기)
```

- `NEXTAUTH_SECRET` 생성: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` 결과를 붙여넣는다(값을 문서·저장소에 남기지 말 것).
- 로컬 DB 생성: `createdb qcost` (또는 pgAdmin에서 qcost 생성). 클라우드는 Connection String을 DATABASE_URL에 붙여넣기.

## 4. 스키마 적용 + 시드

```bash
npx prisma migrate deploy            # 마이그레이션 적용(테이블 11개 + User 인증 필드)
npx prisma db seed                   # 표준 Q-cost 34코드만 시드 (더미 데이터 없음)
```

## 5. 초기 관리자(ADMIN) 부트스트랩

자가 회원가입은 없다. 최초 ADMIN은 1회성 CLI로 생성한다(관리자 승인 하에 실행):

```bash
# 실제 값은 각자 지정. 비밀번호는 12자 이상. (아래는 형식 예시 — 실제 비밀번호를 커밋/공유 금지)
BOOTSTRAP_ADMIN_EMAIL=admin@회사.com \
BOOTSTRAP_ADMIN_PASSWORD='<12자 이상 비밀번호>' \
BOOTSTRAP_ADMIN_NAME='관리자' \
node --env-file=.env scripts/bootstrap-admin.mjs
```

- 안전장치: 활성 ADMIN이 이미 있으면 **거부**(1회성). 이메일 중복·12자 미만 거부. 비밀번호는 **bcrypt 해시로만 저장**하며 화면·로그·감사에 평문/해시를 남기지 않는다.
- 생성 없이 점검만: 끝에 `--dry-run` 추가.

## 6. 실행 + 최초 로그인·비밀번호 변경

```bash
npm run dev        # http://localhost:3000
```

1. `/login`에서 부트스트랩 계정으로 로그인.
2. 최초 로그인 시 **비밀번호 변경이 강제**된다(`/change-password`) → 새 비밀번호(12자 이상)로 변경 후 대시보드 진입.
3. `user` 화면(ADMIN)에서 담당자 생성 → 시스템이 **임시 비밀번호를 1회만 표시**(복사 버튼) → 담당자에게 안전하게 전달 → 담당자도 최초 로그인 시 변경.
4. 미로그인 상태로 앱 화면 접근 시 자동으로 `/login`으로 이동한다(환경 무관).

## 7. 실데이터 넣기 (v7 엑셀) — 로그인 후

1. `cost` 화면 → [Import] → `data/20260709_MEGC_품질비용관리(Q-cost v7)…xlsx` 선택 (부서 6시트 자동 인식)
2. `sales` 화면 → [Import] → 같은 파일 (매출_입력 시트)
3. `home` 대시보드에서 확인: **2026-06 금월 9,590천원 / 누적 26,236.435천원**이면 정상.

## 8. 테스트·검증

```bash
npm test                         # 단위(formulas·agg·import·auth·guards) 104
npx prisma studio                # DB 내용 눈으로 확인
```

- 통합 검증(선택): 개발 서버 기동 후 실로그인 기반 스크립트 —
  `NEXTAUTH_URL=http://localhost:3111 next dev -p 3111` 실행 → 별 터미널에서
  `node --env-file=.env scripts/verify-functional.mjs`(업무 기능) ·
  `scripts/verify-phase11c.mjs`(역할·테넌트·인증) 실행. 테스트 계정은 자동 정리된다.

## 9. 자주 나는 오류

| 증상 | 해결 |
|---|---|
| `P1001 Can't reach database` | PostgreSQL 실행 여부·DATABASE_URL 오타 확인 |
| 마이그레이션 충돌 | 개발 초기라면 `npx prisma migrate reset` (데이터 삭제됨 주의) |
| 로그인해도 401 / 화면이 계속 /login | `NEXTAUTH_SECRET`·`NEXTAUTH_URL` 설정 확인(URL은 접속 포트와 일치) |
| 로그인 후 계속 비밀번호 변경 화면 | 최초 임시 비밀번호 상태 — 새 비밀번호(12자↑)로 변경하면 해제 |
| 401 UNAUTHORIZED | 미로그인 — `/login`에서 로그인(개발용 우회 헤더는 제거됨) |
| 403 PASSWORD_CHANGE_REQUIRED | 임시 비밀번호 미변경 — 먼저 비밀번호 변경 |
| Import 후 화면 비어있음 | 필터의 공장·연월이 데이터와 일치하는지 확인 |
| 423 오류 | 해당 월이 마감됨 — close 화면에서 ADMIN 재오픈 |
| 임률 화면 403 | 계정 역할이 MANAGER 미만 — user 화면에서 역할 변경 |

## 10. 운영 전환 체크리스트 (정식 절차)

운영/스테이징 최초 기동은 아래 순서대로 1회 수행한다. 비밀값은 서버 환경에만 두고 출력·커밋하지 않는다.

1. [ ] **환경변수** — 서버에 `DATABASE_URL`·`NEXTAUTH_URL`(운영 도메인)·`NEXTAUTH_SECRET`(32바이트 base64 난수, 아래 명령으로 생성) 등록. `.env`는 커밋 금지.
   - `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` → 결과를 `NEXTAUTH_SECRET`에 설정(값은 어디에도 기록하지 않음).
2. [ ] **스키마 적용** — `npx prisma migrate deploy` (리셋 아님, 기존 데이터 보존).
3. [ ] **시드** — `npx prisma db seed` (표준 Q-cost 34코드만, 더미 없음).
4. [ ] **초기 ADMIN 부트스트랩** — `scripts/bootstrap-admin.mjs` 1회 실행(§5). 활성 ADMIN 존재 시 자동 거부. 먼저 `--dry-run`으로 안전장치 점검 권장.
5. [ ] **최초 로그인 동선** — `/login` 로그인 → `/change-password` 강제 변경(12자↑) → 대시보드.
6. [ ] **담당자 계정** — `user` 화면(ADMIN)에서 생성 → 임시 비밀번호 1회 표시(복사)·전달 → 담당자도 최초 로그인 시 변경.
7. [ ] **차단 확인** — 미인증 요청이 전부 401/`/login`으로 막히는지 확인(개발용 우회 없음).

## 11. 배포(요약)

- Vercel + 관리형 PostgreSQL(Supabase/Neon) 권장. §10 체크리스트를 배포 파이프라인에 편입.
- 커밋 규칙: 단계 완료마다 `feat:`/`fix:` 커밋 (CLAUDE.md §3-9).

---
*변경이력: v1.0 (2026-07-14) 최초 작성. (2026-07-16) Phase 11 인증 반영 — NEXTAUTH env·초기 ADMIN 부트스트랩·최초 로그인/비밀번호 변경 동선·인증 오류 표. (2026-07-16) Phase 11 DoD 마감 — §10 운영 전환 체크리스트 정식 편입.*
