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

## 3. DB 연결 (.env)

프로젝트 루트에 `.env` 파일 생성:

```env
DATABASE_URL="postgresql://사용자:비밀번호@localhost:5432/qcost"
NEXTAUTH_SECRET="openssl rand -base64 32 결과 붙여넣기"
NEXTAUTH_URL="http://localhost:3000"
```

- 로컬 DB 생성: `createdb qcost` (또는 pgAdmin에서 qcost 데이터베이스 생성)
- 클라우드(Supabase/Neon) 사용 시 대시보드의 Connection String을 DATABASE_URL에 붙여넣기.

## 4. 스키마 적용 + 시드

```bash
npx prisma migrate dev --name init   # 테이블 11개 생성
npx prisma db seed                   # 표준 Q-cost 34코드만 시드 (더미 데이터 없음)
```

## 5. 실행

```bash
npm run dev        # http://localhost:3000
```

첫 실행 흐름: 회원가입(첫 사용자=ADMIN·조직 생성) → org 화면에서 공장·부서 등록 → user 화면에서 담당자 초대 → target 화면에서 연간 목표 입력.

## 6. 실데이터 넣기 (v7 엑셀)

1. `cost` 화면 → [Import] → `data/20260709_MEGC_품질비용관리_Q-cost_v7__…xlsx` 선택 (부서 6시트 자동 인식)
2. `sales` 화면 → [Import] → 같은 파일 (매출_입력 시트)
3. `home` 대시보드에서 확인: **2026-06 금월 9,590천원 / 누적 26,236.435천원**이면 정상.

## 7. 테스트·검증

```bash
npm test                         # formulas + Import 픽스처 검증
npx prisma studio                # DB 내용 눈으로 확인
```

## 8. 자주 나는 오류

| 증상 | 해결 |
|---|---|
| `P1001 Can't reach database` | PostgreSQL 실행 여부·DATABASE_URL 오타 확인 |
| 마이그레이션 충돌 | 개발 초기라면 `npx prisma migrate reset` (데이터 삭제됨 주의) |
| Import 후 화면 비어있음 | 필터의 공장·연월이 데이터와 일치하는지 확인 |
| 423 오류 | 해당 월이 마감됨 — close 화면에서 ADMIN 재오픈 |
| 임률 화면 403 | 계정 역할이 MANAGER 미만 — user 화면에서 역할 변경 |

## 9. 배포(요약)

- Vercel + 관리형 PostgreSQL(Supabase/Neon) 권장. 환경변수 3종 등록 → `npx prisma migrate deploy` → 배포.
- 커밋 규칙: 단계 완료마다 `feat:`/`fix:` 커밋 (CLAUDE.md §3-9).

---
*변경이력: v1.0 (2026-07-14) 최초 작성.*
