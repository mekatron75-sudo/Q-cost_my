# CSS가이드.md — 품질비용(Q-cost) SaaS 프론트엔드 (v1.0)

> 버전: v1.0 | 갱신: 2026-07-14 | 스택: Next.js + Tailwind + shadcn/ui
> 색·크기는 아래 CSS 변수로만 — Tailwind 임의 색 클래스(bg-blue-500 등) 금지. 정본 수치: 디자인규칙 v1.0.

---

## 1. 테마 토큰 (globals.css — 이 블록 그대로)

```css
:root, [data-theme="blue"] {
  --bg:#0a1526; --surface:#101f38; --surface2:#162a4c; --surface3:#1b3358;
  --border:#22406e; --text:#e9effc; --dim:#93a7cd; --faint:#5f74a0;
  --accent:#4d9bff; --accent-strong:#77b4ff; --accent-soft:rgba(77,155,255,.14);
  --amber:#ffb547; --amber-soft:rgba(255,181,71,.14);
  --danger:#ff6b6b; --danger-soft:rgba(255,107,107,.14);
  --ok:#3fd99a; --btn-txt:#08152b;
}
[data-theme="white"] {
  --bg:#f3f6fb; --surface:#ffffff; --surface2:#eaf0f9; --surface3:#dfe8f6;
  --border:#cfdaec; --text:#1b2740; --dim:#5c6b8c; --faint:#94a3c0;
  --accent:#2563eb; --accent-strong:#1d4ed8; --accent-soft:rgba(37,99,235,.10);
  --amber:#d97706; --amber-soft:rgba(217,119,6,.12);
  --danger:#dc2626; --danger-soft:rgba(220,38,38,.10);
  --ok:#059669; --btn-txt:#ffffff;
}
[data-theme="green"] {
  --bg:#0b1b15; --surface:#10241c; --surface2:#163227; --surface3:#1c3f31;
  --border:#275842; --text:#e9f6ee; --dim:#96c3ad; --faint:#618c77;
  --accent:#2fbf8f; --accent-strong:#5cd9ae; --accent-soft:rgba(47,191,143,.14);
  --amber:#ffc14d; --amber-soft:rgba(255,193,77,.14);
  --danger:#ff6b6b; --danger-soft:rgba(255,107,107,.14);
  --ok:#67e2b3; --btn-txt:#06231a;
}
/* Q-cost 분류 4색 — 전 테마 공통 */
:root {
  --cat-a:#5aa7ff; --cat-a-soft:rgba(90,167,255,.14);
  --cat-p:#3fd99a; --cat-p-soft:rgba(63,217,154,.14);
  --cat-if:#ffb547; --cat-if-soft:rgba(255,181,71,.14);
  --cat-ef:#ff6b6b; --cat-ef-soft:rgba(255,107,107,.14);
}
body { background:var(--bg); color:var(--text);
  font-family:"Pretendard",system-ui,sans-serif; font-size:13px; }
```
- 테마 전환: `<html data-theme="blue|white|green">` 속성만 교체. 저장은 사용자설정 API(localStorage 금지).
- shadcn 매핑: `--background→--bg, --card→--surface, --primary→--accent, --destructive→--danger, --muted-foreground→--dim, --radius:6px`.

## 2. 프레임 컴포넌트 스펙

```css
.topbar  { height:44px; background:var(--surface); border-bottom:1px solid var(--border);
           display:flex; align-items:center; gap:12px; padding:0 14px; position:sticky; top:0; z-index:40; }
.sidebar { width:200px; background:var(--surface); border-right:1px solid var(--border);
           position:fixed; top:44px; bottom:0; overflow-y:auto; scrollbar-width:thin; }
.side-group { font-size:10px; font-weight:800; color:var(--faint); letter-spacing:.08em;
              padding:10px 14px 4px; text-transform:uppercase; }
.side-item  { display:flex; gap:8px; padding:7px 14px; font-size:13px; color:var(--dim); cursor:pointer; }
.side-item:hover { background:var(--surface3); color:var(--text); }
.side-item.active { background:var(--accent-soft); color:var(--accent-strong);
                    border-right:2px solid var(--accent); font-weight:700; }
.main    { margin-left:200px; min-height:calc(100vh - 44px); }
.actionbar { height:42px; background:var(--surface); border-bottom:1px solid var(--border);
             display:flex; align-items:center; gap:8px; padding:0 12px; position:sticky; top:44px; z-index:30; }
```

## 3. CompactTable (엑셀형 — 레이아웃 규칙 5·6)

```css
.ct-wrap  { overflow:auto; border:1px solid var(--border); border-radius:6px; margin:10px; background:var(--surface); }
.ct       { border-collapse:collapse; width:100%; font-size:12.5px; line-height:1.7; }
.ct th    { position:sticky; top:0; z-index:5; background:var(--surface2); color:var(--dim);
            font-size:12px; font-weight:700; padding:3px 6px; border:1px solid var(--border); white-space:nowrap; }
.ct td    { padding:2px 6px; border:1px solid var(--border); }
.ct td.num  { text-align:right; font-variant-numeric:tabular-nums; }
.ct td.calc { color:var(--dim); background:var(--surface2); }      /* 인건비·합계·누적 계산열 */
.ct tr.total td { font-weight:800; background:var(--surface2); position:sticky; bottom:0; }
.ct td input, .ct td select { width:100%; background:transparent; border:0; color:var(--text);
                              font:inherit; text-align:inherit; outline:none; }
.ct td:focus-within { outline:2px solid var(--accent); outline-offset:-2px; background:var(--accent-soft); }
```

## 4. 버튼·뱃지·KPI

```css
.btn { height:28px; padding:0 12px; border-radius:6px; border:1px solid var(--border);
       background:var(--surface2); color:var(--text); font-size:12px; font-weight:700; cursor:pointer; }
.btn.primary { background:var(--accent); border-color:var(--accent); color:var(--btn-txt); }
.btn:hover { background:var(--surface3); } .btn.primary:hover { background:var(--accent-strong); }

.badge { display:inline-flex; align-items:center; height:18px; padding:0 7px; border-radius:9px;
         font-size:11px; font-weight:700; }
.badge.cat-a  { color:var(--cat-a);  background:var(--cat-a-soft); }
.badge.cat-p  { color:var(--cat-p);  background:var(--cat-p-soft); }
.badge.cat-if { color:var(--cat-if); background:var(--cat-if-soft); }
.badge.cat-ef { color:var(--cat-ef); background:var(--cat-ef-soft); }
.badge.ok { color:var(--ok); background:rgba(63,217,154,.14); }
.badge.warn { color:var(--amber); background:var(--amber-soft); }
.badge.danger { color:var(--danger); background:var(--danger-soft); }

.kpi { background:var(--surface); border:1px solid var(--border); border-radius:6px; padding:9px 12px; }
.kpi .label { font-size:11px; color:var(--dim); font-weight:700; }
.kpi .value { font-size:24px; font-weight:800; font-variant-numeric:tabular-nums; }
.kpi .unit  { font-size:11px; color:var(--dim); margin-left:3px; }

.banner.confidential { background:var(--danger-soft); border:1px solid var(--danger);
                       color:var(--danger); padding:6px 12px; border-radius:6px;
                       font-size:12px; font-weight:700; margin:10px 10px 0; }
```

## 5. 차트 색 (Recharts)

- 스택바·도넛: A=`var(--cat-a)`, P=`var(--cat-p)`, IF=`var(--cat-if)`, EF=`var(--cat-ef)`, 합계 라인=`var(--accent)`.
- 그리드선 `var(--border)`, 축 라벨 `var(--dim)` 11px. 툴팁 배경 `var(--surface2)`.

## 6. 반응형·접근성

- 브레이크포인트: <900px 사이드바 오버레이(햄버거), 테이블은 가로 스크롤 유지(열 숨김 금지 — 엑셀 동등성).
- 키보드: 테이블 셀 Tab/Enter 이동, 포커스 링 항상 표시. `prefers-reduced-motion` 시 전환 애니메이션 제거.

---
*변경이력: v1.0 (2026-07-14) 최초 작성.*
