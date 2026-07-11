# API명세.md — KPI Board API 명세

> 3단계 산출물. Next.js App Router Route Handler(route.ts)로 구현. 모든 응답 JSON(Export 제외).
> 공통: companyId=1 고정(설치형). 에러 응답 `{ error: { code, message } }`, HTTP 상태코드 준수.

---

## 라우터 구조

```
app/api/
├─ dashboard/route.ts        GET  대시보드 집계
├─ records/route.ts          GET(목록)·POST(단건 추가)
├─ records/[id]/route.ts     PUT(수정)·DELETE(삭제)
├─ import/route.ts           POST 엑셀 Import (multipart)
├─ export/route.ts           GET  엑셀 Export (.xlsx 스트림)
├─ mapping-profiles/route.ts GET·POST
├─ meta/route.ts             GET  필터 옵션·부문 배지 건수
└─ settings/route.ts         GET·PUT (테마 등)
```

## 1. GET /api/dashboard

Query: `year=all|2021|2022` `region=all|아시아…` `category=all|스마트폰…`

응답 200:
```json
{
  "count": 1033, "rev": 4268483, "op": 1037201,
  "monthly": [[81794,24287], "...12개 [매출,이익]"],
  "region":   {"아시아":1325637, "...": 0},
  "category": {"스마트폰":2680003, "...": 0},
  "top":      [["Galaxy Z Flip4",407652], "...8개"],
  "channel":  {"오프라인 매장":{"개인":52111,"기업":257860,"공공기관":131240}, "...": {}},
  "reps":     [["Priya Nair",335018,78289], "...10개 [이름,매출,이익]"],
  "bubble":   [["Priya Nair",15.1,23.4,335018], "...전체 [이름,평균할인%,이익률%,매출]"]
}
```
- `year=all`이면 전체 기간. monthly는 연도 필터 시 해당 연도 1~12월, all이면 월 합산 12칸.

## 2. GET /api/records

Query: `page=1` `limit=100` `search=` `year=` `region=` `category=` `sort=orderDate` `dir=desc`

응답 200: `{ "rows": [SalesRecord...], "total": 1033, "page": 1, "pages": 11, "extraKeys": ["담당부서"] }`
- rows의 각 행은 표준 필드 + `extraFields` 객체. `extraKeys`는 테이블 동적 컬럼 생성용(전체 데이터의 extraFields 키 합집합).

## 3. POST /api/records — 단건 추가
Body: 표준 필드(orderId~cogs) + extraFields?. revenue/profit은 서버 계산. 201 반환, orderId 중복 시 409.

## 4. PUT /api/records/[id]
Body: 수정 필드만. quantity/unitPrice/discountRate/cogs 변경 시 revenue·profit 서버 재계산. 200.

## 5. DELETE /api/records/[id] → 200 `{deleted:1}`. 다중: `DELETE /api/records?ids=1,2,3`

## 6. POST /api/import (★핵심)

multipart/form-data: `file`(.xlsx) + `mapping`(JSON 문자열)

mapping 형식: `{"주문ID":{"target":"orderId"}, "담당부서":{"target":"__extra__"}, "비고":{"target":"__skip__"}}`

처리 순서(서버):
1. SheetJS로 파싱 — **수식 셀은 캐시값(v) 사용, 없으면 재계산**
2. 행별 검증(DB구성.md §5) → 실패 행은 건너뛰고 사유 기록
3. `prisma.salesRecord.upsert` (where: companyId_orderId) — 트랜잭션 배치(500행 단위)
4. ImportLog 생성

응답 200: `{ "logId": 7, "totalRows": 534, "inserted": 534, "updated": 0, "failed": 0, "failDetail": [] }`

## 7. GET /api/export

Query: records와 동일 필터. **DB 조회 결과**를 SheetJS로 .xlsx 생성:
- 표준 15컬럼(원본 한글 컬럼명 그대로) + extraFields 키를 추가 컬럼으로 복원
- 헤더: `Content-Disposition: attachment; filename="KPI_영업매출_YYYYMMDD.xlsx"`, 한글 안전(UTF-8 인코딩된 filename*)

## 8. GET /api/meta

응답: `{ "years":[2021,2022], "regions":[...], "categories":[...], "departments":[{"code":"SALES","name":"영업·매출","isActive":true,"count":1033}, ...] }`
(사이드바 배지 = departments[].count)

## 9. mapping-profiles / settings

- GET /api/mapping-profiles → `[{id,name,mapping}]` / POST → 저장(동명 시 갱신)
- GET /api/settings → `{theme:"blue", companyDisplayName:"(주)데모전자"}` / PUT → 갱신

## 에러 코드 표준

| HTTP | code | 예 |
|---|---|---|
| 400 | VALIDATION | 필수 매핑 누락, 형식 오류 |
| 404 | NOT_FOUND | 없는 record id |
| 409 | DUPLICATE | orderId 중복(단건 추가 시) |
| 413 | FILE_TOO_LARGE | 20MB 초과 |
| 500 | INTERNAL | 서버 오류(로그 남김) |
