/**
 * components/dashboard/HomeDashboard.tsx  — 화면 home 인터랙티브 대시보드(Chart.js)
 * 역할: 서버 계산 API(/api/dashboard·/analytics/dept·/cost-entries 등)를 받아 KPI·월추이·PAF도넛(드릴다운)·부서스택·상세표 +
 *       제품군별 차트·실패비용 TOP5·최근 이슈 TOP5·경고 알림·과제 Top5 패널을 렌더
 * 연결: /api/dashboard(집계·KPI) · /api/analytics/dept·product-group?mode=cum · /api/dashboard/alerts ·
 *       /api/tasks?top=5 · /api/cost-entries(원장 행 — 실패비용 TOP5·최근 이슈 TOP5 둘 다 이 원장을 IF/EF만 걸러 같은 표를 금액순/발생일순으로만 다르게 정렬) / lib/calc는 서버에서만 계산
 * ✅할것: 모든 수치는 API에서(계산값 재구현 금지 — TOP5/표는 서버가 준 row.total 정렬·그룹핑만), 도넛 클릭→분류/부서 드릴다운(재클릭 해제)
 * ⛔말것: KPI·비율 공식 클라이언트 재구현 금지, localStorage·목업·하드코딩 집계 금지
 * 최근변경: 2026-12-03 월별추이 실패비중 선을 --text 점선으로(외부실패 막대와 색 구분), 상세 비용 내역 발생일 최신순 정렬, 실패비용/최근이슈 TOP5 표 고정열 nowrap·상세내용만 말줄임, Q-cost 구성비 범례 최소폭(180px)+줄바꿈 — 좁은 카드에서 범례 글자 세로 끊김 수정 (이전: 2026-08-24 최근 이슈 TOP5를 IF/EF CostEntry 표로 교체)
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";
import ActionBar from "@/components/frame/ActionBar";
import { cumulativeRows, applyFilters, toggle, type DashRow } from "@/lib/dashboard/filter";

Chart.register(...registerables);

const ALL = "ALL"; // 기준연월 "전체(연간)" 센티널 — 해당 연도 전체 데이터 기준
const CAT: Category[] = ["A", "P", "IF", "EF"];
const CAT_LABEL: Record<Category, string> = { A: "평가(A)", P: "예방(P)", IF: "내부실패(IF)", EF: "외부실패(EF)" };
const CAT_COLOR: Record<Category, string> = { A: "#1E6FFF", P: "#2DD4A7", IF: "#FFC542", EF: "#FF5A5F" };

type Category = "A" | "P" | "IF" | "EF";
interface Sums { A: number; P: number; IF: number; EF: number; total: number; ratio?: Sums }
interface DeptRow extends Sums { dept: string }
interface ProductGroupRow extends Sums { productGroup: string }
interface TrendRow extends Sums { yearMonth: string }
interface Alert { severity: "warn" | "danger"; message: string }
interface TaskRow { id: string; deptName: string; title: string; category: string | null; ownerName: string; dueDate: string | null; progressPct: number; status: string }
interface Dashboard {
  yearMonth: string;
  month: Sums; cumulative: Sums;
  target: { targetSales: number; amounts: Sums; ratioPct: Sums };
  byDept: DeptRow[];
  kpi: { failureRatio: number; conformanceRatio: number; totalRatio: number; achievement: number };
  trend: TrendRow[];
}
type EntryRow = DashRow;

const fmtKw = (n: number) => (n ?? 0).toLocaleString("ko-KR", { maximumFractionDigits: 3 });
const fmtKw1 = (n: number) => (n ?? 0).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtPct = (n: number, d = 4) => `${(n ?? 0).toFixed(d)}%`;
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

export default function HomeDashboard() {
  const [allRows, setAllRows] = useState<EntryRow[] | null>(null);
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [deptCum, setDeptCum] = useState<DeptRow[] | null>(null);
  const [productGroupCum, setProductGroupCum] = useState<ProductGroupRow[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [taskTop, setTaskTop] = useState<TaskRow[] | null>(null);
  const [yearMonth, setYearMonth] = useState<string>("");
  const [err, setErr] = useState<string | null>(null);

  // 드릴다운/필터
  const [fDept, setFDept] = useState("");
  const [fCat, setFCat] = useState<"" | Category>("");
  const [fCode, setFCode] = useState("");
  const [search, setSearch] = useState("");
  const [themeTick, setThemeTick] = useState(0);

  // 존재하는 월 목록(오름차순) — 기본값·옵션·연도 파생의 단일 출처
  const months = useMemo(
    () => (allRows ? [...new Set(allRows.map((r) => r.yearMonth))].sort() : []),
    [allRows],
  );

  // "전체(연간)" 여부 및 유효 기준월 파생
  const isAll = yearMonth === ALL;
  const year = (isAll ? (months[months.length - 1] ?? "") : yearMonth).slice(0, 4);
  // 전체=연말(YYYY-12)까지 누적 = 연간 전체. 월 선택=해당 월.
  const effYearMonth = isAll ? (year ? `${year}-12` : "") : yearMonth;
  const refMonthNum = isAll ? 12 : (yearMonth ? parseInt(yearMonth.slice(5, 7), 10) : 12);

  // 1) 원장 전체 로드 → 기본 기준월 = 데이터가 존재하는 최신 월
  useEffect(() => {
    getJson<{ rows: EntryRow[] }>("/api/cost-entries")
      .then((d) => {
        setAllRows(d.rows);
        const ms = [...new Set(d.rows.map((r) => r.yearMonth))].sort();
        setYearMonth((cur) => cur || ms[ms.length - 1] || "2026-06");
      })
      .catch((e) => setErr(String(e.message ?? e)));
  }, []);

  // 2) 기준월(유효값) 변경 → 집계·부서누적 로드
  useEffect(() => {
    if (!effYearMonth) return;
    Promise.all([
      getJson<Dashboard>(`/api/dashboard?yearMonth=${effYearMonth}`),
      getJson<{ rows: DeptRow[] }>(`/api/analytics/dept?yearMonth=${effYearMonth}&mode=cum`),
      getJson<{ rows: ProductGroupRow[] }>(`/api/analytics/product-group?yearMonth=${effYearMonth}&mode=cum`),
      getJson<{ alerts: Alert[] }>(`/api/dashboard/alerts?yearMonth=${effYearMonth}`),
      getJson<{ tasks: TaskRow[] }>(`/api/tasks?top=5`),
    ])
      .then(([d, dep, pg, al, tk]) => {
        setDash(d); setDeptCum(dep.rows); setProductGroupCum(pg.rows);
        setAlerts(al.alerts); setTaskTop(tk.tasks);
      })
      .catch((e) => setErr(String(e.message ?? e)));
  }, [effYearMonth]);

  // 테마 변경 시 차트 색 갱신
  useEffect(() => {
    const obs = new MutationObserver(() => setThemeTick((t) => t + 1));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  // 누적(기준월까지) 원장 — 상세표/TOP10/버블 소스
  const cumRows = useMemo(
    () => (allRows ? cumulativeRows(allRows, year, refMonthNum) : []),
    [allRows, year, refMonthNum],
  );
  // 상세표 — 발생일 최신순(같은 날짜는 API 순서 유지: 안정 정렬)
  const filtered = useMemo(
    () => applyFilters(cumRows, { dept: fDept, category: fCat, code: fCode, search })
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
    [cumRows, fDept, fCat, fCode, search],
  );

  const depts = useMemo(() => (deptCum ? deptCum.map((d) => d.dept) : []), [deptCum]);
  const codes = useMemo(() => [...new Set(cumRows.map((r) => r.code))].sort(), [cumRows]);

  // 실패비용 TOP5 — 내부실패(IF)+외부실패(EF) 건 중 금액(row.total) 큰 개별 건 상위 5개(코드 그룹핑 아님 — 건 수가 5건 미만이면 그만큼만 표시)
  const failureRows = useMemo(() => cumRows.filter((r) => r.category === "IF" || r.category === "EF"), [cumRows]);
  const failureTop5 = useMemo(() => [...failureRows].sort((a, b) => b.total - a.total).slice(0, 5), [failureRows]);
  // 최근 이슈 TOP5 — 실패비용 TOP5와 동일 대상(IF+EF)·동일 표 구성, 발생일 최신순
  const recentFailureTop5 = useMemo(() => [...failureRows].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)).slice(0, 5), [failureRows]);

  const resetFilters = () => { setFDept(""); setFCat(""); setFCode(""); setSearch(""); };

  if (err) {
    return (
      <>
        <ActionBar title="대시보드" sub="홈 › 인터랙티브 · 드릴다운" help="home" />
        <div className="coming"><h2>데이터를 불러오지 못했습니다</h2><p className="dim">{err}</p></div>
      </>
    );
  }

  return (
    <>
      <ActionBar title="대시보드" sub="홈 › 인터랙티브 · 드릴다운" help="home">
        <a className="btn export" href={`/api/report/monthly/export?yearMonth=${effYearMonth}`}>⬇ Export</a>
      </ActionBar>

      <div style={{ padding: "12px 14px" }}>
        {/* 필터바 */}
        <div className="card" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", padding: "12px 14px", marginBottom: 12 }}>
          <Field label="기준연월">
            <select className="pick" value={yearMonth} onChange={(e) => setYearMonth(e.target.value)}>
              <option value={ALL}>전체 (연간)</option>
              {months.map((m) => <option key={m} value={m}>{m} (누적)</option>)}
            </select>
          </Field>
          <Field label="부서">
            <select className="pick" value={fDept} onChange={(e) => setFDept(e.target.value)}>
              <option value="">전체 부서</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="분류">
            <select className="pick" value={fCat} onChange={(e) => setFCat(e.target.value as Category | "")}>
              <option value="">전체 분류</option>
              {CAT.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
            </select>
          </Field>
          <Field label="Code">
            <select className="pick" value={fCode} onChange={(e) => setFCode(e.target.value)}>
              <option value="">전체 Code</option>
              {codes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <button className="btn" onClick={resetFilters}>필터 초기화</button>
          <span className="badge b-ok" style={{ height: 24 }}>● 실 DB · {allRows?.length ?? 0}건</span>
          {dash && <span className="badge b-warn" style={{ height: 24 }}>목표매출 {fmtKw(dash.target.targetSales)}천원 · 1%</span>}
        </div>

        {!dash ? (
          <div className="coming"><h2 className="dim">불러오는 중…</h2></div>
        ) : (
          <>
            {/* KPI */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(185px,1fr))", gap: 12, marginBottom: 12 }}>
              <Kpi label={isAll ? `연간 누적 (${year})` : `누적 Q-cost (~${yearMonth})`} value={`${fmtKw1(dash.cumulative.total)}`} unit="천원" />
              <Kpi label={isAll ? "연간 합계" : "금월 Q-cost"} value={fmtKw1(isAll ? dash.cumulative.total : dash.month.total)} unit="천원" tone="a" />
              <Kpi label="매출대비 Q-cost 비율" value={fmtPct(dash.kpi.failureRatio, 2)} tone="r" sub={`목표 0.25% 이내`} />
              <Kpi label="매출 대비 예방/평가 비용 비율" value={fmtPct(dash.kpi.conformanceRatio, 1)} tone="y" sub={`목표 ${(dash.target.ratioPct.A + dash.target.ratioPct.P).toFixed(2)}% 이내`} />
              <Kpi label="목표 달성률" value={dash.kpi.achievement.toFixed(1)} unit="%" tone="g" />
            </div>

            {/* 월별 추이 콤보 + Q-cost 구성비(누적) — 우측 열 폭을 아래 3등분 행의 마지막 열과 일치시킴(2:1) */}
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }} className="grid-charts">
              <Card title="월별 Q-cost 추이 · 실패비용 비중" sub="막대=분류별 월간 비용(좌축, 천원) · 선=실패비용 비중 %(우축)">
                <TrendChart trend={dash.trend} tick={themeTick} height={260} />
              </Card>
              <Card title="Q-cost 구성비 (누적)" sub="PAF 구조 — 조각/범례 클릭 → 분류 필터 (재클릭 해제)">
                <CategoryCompositionDonut
                  sums={dash.cumulative}
                  tick={themeTick} height={230}
                  activeIndex={fCat ? CAT.indexOf(fCat) : -1}
                  onSlice={(i) => setFCat((cur) => toggle(cur, CAT[i]))}
                />
              </Card>
            </div>

            {/* 실패비용 TOP5 · 부서×분류 비용(누적) · 제품군별 Q-cost(누적) — 3등분, 우측 열은 위 도넛과 폭 일치 */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 12 }} className="grid-charts">
              <Card title="실패비용 TOP5" sub="내부실패(IF)+외부실패(EF) 건 중 금액 큰 순">
                <FailureTop5Table rows={failureTop5} />
              </Card>
              <Card title="부서 × 분류 비용 (누적)" sub="부서별 비용 구조 (스택)">
                <DeptStackChart rows={deptCum ?? []} tick={themeTick} height={220} />
              </Card>
              <Card title="제품군별 Q-cost (누적)" sub="차종/모델 기준 — 마스터에 등록된 활성 제품군만 표시">
                <ProductGroupChart rows={productGroupCum ?? []} tick={themeTick} height={220} />
              </Card>
            </div>

            {/* 경고 알림 · 과제 Top5 · 이슈 Top5 */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 12 }} className="grid-charts">
              <Card title="Q-cost 경고 알림" sub="임계값 기반 규칙 판정">
                <AlertsList alerts={alerts ?? []} />
              </Card>
              <Card title="주요 과제 현황 Top5" sub="기한 임박순" action={
                <button
                  type="button" className="btn" style={{ fontSize: 11, height: 24, padding: "0 9px" }}
                  onClick={() => window.open("/task", "_blank", "width=1200,height=800,noopener,noreferrer")}
                >과제 관리 바로가기</button>
              }>
                <TaskTop5Table rows={taskTop ?? []} />
              </Card>
              <Card title="최근 이슈 Top5" sub="내부실패(IF)+외부실패(EF) 건 중 발생일 최신순">
                <FailureTop5Table rows={recentFailureTop5} rankLabel="순번" />
              </Card>
            </div>

            {/* 상세표 */}
            <div className="card" style={{ marginTop: 12, padding: "13px 15px" }}>
              <div className="ch-t">상세 비용 내역</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "8px 0" }}>
                <input className="pick" style={{ flex: "0 0 320px", height: 30, borderRadius: 15 }}
                  placeholder="🔍 부서, Code, 항목, 상세내용 검색…" value={search} onChange={(e) => setSearch(e.target.value)} />
                {(fDept || fCat || fCode) && <button className="btn" onClick={resetFilters}>필터 해제</button>}
                <span className="dim" style={{ marginLeft: "auto", fontSize: 12 }}>
                  {filtered.length}건 · 합계 {fmtKw(filtered.reduce((a, r) => a + r.total, 0))}천원
                </span>
              </div>
              <DetailTable rows={filtered} />
            </div>
            <div className="note">※ 모든 수치는 서버 계산 API에서 조회(계산값 저장·재구현 없음). 도넛 조각을 클릭하면 분류·부서로 드릴다운됩니다.</div>
          </>
        )}
      </div>
    </>
  );
}

// ── 프리미티브 ───────────────────────────────────────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 10.5, color: "var(--faint)", marginBottom: 4, fontWeight: 700 }}>{label}</label>
      {children}
    </div>
  );
}
function Card({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: "13px 15px 9px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div className="ch-t" style={{ fontSize: 13.5, fontWeight: 800 }}>{title}</div>
        {action}
      </div>
      {sub && <div className="dim" style={{ fontSize: 11, margin: "2px 0 10px" }}>{sub}</div>}
      {children}
    </div>
  );
}
function Kpi({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: "a" | "g" | "r" | "y" }) {
  const border = tone === "g" ? "var(--ok)" : tone === "r" ? "var(--danger)" : tone === "y" ? "var(--amber)" : "var(--accent)";
  return (
    <div className="card" style={{ borderLeft: `3px solid ${border}`, padding: "11px 13px" }}>
      <div className="dim" style={{ fontSize: 11, fontWeight: 700 }}>{label}</div>
      <div style={{ fontSize: 23, fontWeight: 800, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
        {value}{unit && <span className="dim" style={{ fontSize: 11, marginLeft: 3 }}>{unit}</span>}
      </div>
      {sub && <div style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ── 차트 컴포넌트 (Chart.js 생명주기) ─────────────────
function useChart(factory: () => ChartConfiguration, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    chartRef.current = new Chart(ref.current, factory());
    return () => chartRef.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

function TrendChart({ trend, tick, height }: { trend: TrendRow[]; tick: number; height: number }) {
  const ref = useChart(() => {
    const labels = trend.map((t) => t.yearMonth.slice(5));
    const failLine = trend.map((t) => (t.total ? ((t.IF + t.EF) / t.total) * 100 : 0));
    return {
      type: "bar",
      data: {
        labels,
        datasets: [
          ...CAT.map((c) => ({ label: CAT_LABEL[c], data: trend.map((t) => t[c]), backgroundColor: CAT_COLOR[c], stack: "s", yAxisID: "y", borderRadius: 2, barPercentage: 0.55, categoryPercentage: 0.65 })),
          // 실패비중 선 — 외부실패(빨강) 막대와 구분되도록 테마 글자색(--text)+점선+테두리 점. monotone=100% 초과/0% 미만 곡선 과장 방지
          { type: "line" as const, label: "실패비중 %", data: failLine, borderColor: cssVar("--text"), backgroundColor: cssVar("--text"),
            borderWidth: 2, borderDash: [6, 4], pointRadius: 3.5, pointHoverRadius: 5, pointBorderColor: cssVar("--surface"), pointBorderWidth: 1.5,
            yAxisID: "y1", cubicInterpolationMode: "monotone" as const, order: -1 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: cssVar("--dim"), font: { size: 11 } } } },
        scales: {
          x: { stacked: true, ticks: { color: cssVar("--dim"), autoSkip: false, maxRotation: 0 }, grid: { color: cssVar("--border") } },
          y: {
            stacked: true,
            title: { display: true, text: "금액(천원)", color: cssVar("--dim"), font: { size: 10.5 } },
            ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") },
          },
          y1: {
            position: "right",
            min: 0, max: 100,
            title: { display: true, text: "실패비중(%)", color: cssVar("--text"), font: { size: 10.5 } },
            ticks: { color: cssVar("--text"), stepSize: 20, callback: (v) => `${v}%` }, grid: { drawOnChartArea: false },
          },
        },
      },
    };
  }, [trend, tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

/** Q-cost 구성비(누적) — 도넛(중앙 총합 오버레이) + 분류별 금액·비중 범례 + 실패비용 합계. 범례/조각 클릭 → 분류 필터. */
function CategoryCompositionDonut({ sums, tick, height, activeIndex, onSlice }: {
  sums: Sums; tick: number; height: number; activeIndex: number; onSlice: (i: number) => void;
}) {
  const values = CAT.map((c) => sums[c]);
  const colors = CAT.map((c) => CAT_COLOR[c]);
  const ref = useChart(() => ({
    type: "doughnut",
    data: {
      labels: CAT.map((c) => CAT_LABEL[c]),
      datasets: [{ data: values, backgroundColor: colors, borderColor: cssVar("--surface"), borderWidth: 2, offset: values.map((_, i) => (i === activeIndex ? 12 : 0)) }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: "62%",
      onClick: (_e, els) => { if (els.length) onSlice(els[0].index); },
      plugins: { legend: { display: false } },
    },
  }), [values.join(), colors.join(), activeIndex, tick]);

  const failureTotal = sums.IF + sums.EF;
  const failureRatio = (sums.ratio?.IF ?? 0) + (sums.ratio?.EF ?? 0);

  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, alignItems: "center" }}>
      <div style={{ position: "relative", width: height, maxWidth: "100%", height, flex: "0 1 auto", cursor: "pointer" }}>
        <canvas ref={ref} />
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <div style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{fmtKw1(sums.total)}</div>
          <div className="dim" style={{ fontSize: 10.5 }}>천원</div>
        </div>
      </div>
      {/* 범례 최소 폭 확보 — 카드가 좁으면 도넛 아래로 줄바꿈(글자 세로 끊김 방지) */}
      <div style={{ flex: "1 1 180px", minWidth: 180 }}>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {CAT.map((c, i) => (
            <li key={c} onClick={() => onSlice(i)}
              style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, cursor: "pointer", opacity: activeIndex === -1 || activeIndex === i ? 1 : 0.45 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: CAT_COLOR[c], flex: "0 0 auto" }} />
              <span style={{ flex: 1, whiteSpace: "nowrap" }}>{CAT_LABEL[c]}</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{fmtKw1(sums[c])}</span>
              <span className="dim" style={{ fontSize: 11, width: 46, textAlign: "right" }}>({(sums.ratio?.[c] ?? 0).toFixed(1)}%)</span>
            </li>
          ))}
        </ul>
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--border)", fontSize: 11.5 }}>
          <span className="dim">실패비용 합계</span>{" "}
          <b style={{ fontVariantNumeric: "tabular-nums" }}>{fmtKw1(failureTotal)}</b>
          <span className="dim"> ({failureRatio.toFixed(1)}%)</span>
        </div>
      </div>
    </div>
  );
}

function DeptStackChart({ rows, tick, height }: { rows: DeptRow[]; tick: number; height: number }) {
  const ref = useChart(() => ({
    type: "bar",
    data: {
      labels: rows.map((r) => r.dept),
      datasets: CAT.map((c) => ({ label: CAT_LABEL[c], data: rows.map((r) => r[c]), backgroundColor: CAT_COLOR[c], stack: "s", borderRadius: 2, barPercentage: 0.55, categoryPercentage: 0.65 })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: cssVar("--dim"), font: { size: 10 }, boxWidth: 10 } } },
      scales: {
        x: { stacked: true, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } },
        y: {
          stacked: true,
          title: { display: true, text: "금액(천원)", color: cssVar("--dim"), font: { size: 10.5 } },
          ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") },
        },
      },
    },
  }), [JSON.stringify(rows), tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

function ProductGroupChart({ rows, tick, height }: { rows: ProductGroupRow[]; tick: number; height: number }) {
  const ref = useChart(() => ({
    type: "bar",
    data: {
      labels: rows.map((r) => r.productGroup),
      datasets: [{ label: "합계(천원)", data: rows.map((r) => r.total), backgroundColor: cssVar("--accent"), borderRadius: 3 }],
    },
    options: {
      indexAxis: "y", responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { title: { display: true, text: "금액(천원)", color: cssVar("--dim"), font: { size: 10.5 } }, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } },
        y: { ticks: { color: cssVar("--dim") }, grid: { display: false } },
      },
    },
  }), [JSON.stringify(rows), tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

function FailureTop5Table({ rows, rankLabel = "순위" }: { rows: EntryRow[]; rankLabel?: string }) {
  return (
    <div style={{ overflow: "auto" }}>
      <table className="ct" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr>
            {[rankLabel, "발생일", "부서", "Code", "상세내용", "금액(천원)"].map((h) => (
              <th key={h} style={{ ...miniTh, whiteSpace: "nowrap", textAlign: h === "금액(천원)" ? "right" : "left" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={6} className="dim" style={{ padding: 12, textAlign: "center" }}>데이터가 없습니다</td></tr>
          ) : rows.map((r, i) => (
            <tr key={r.id}>
              {/* 고정 열은 줄바꿈 금지(글자 세로 끊김 방지), 상세내용만 남는 폭을 차지하고 말줄임(전체 문구는 툴팁) */}
              <td style={{ ...miniTd, whiteSpace: "nowrap" }}>{i + 1}</td>
              <td style={{ ...miniTd, whiteSpace: "nowrap" }}>{r.occurredOn}</td>
              <td style={{ ...miniTd, whiteSpace: "nowrap" }}>{r.deptName}</td>
              <td style={{ ...miniTd, whiteSpace: "nowrap" }}>{r.code}</td>
              <td title={r.detail ?? ""} style={{ ...miniTd, width: "100%", maxWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.detail}</td>
              <td style={{ ...miniTd, textAlign: "right", whiteSpace: "nowrap" }}>{fmtKw1(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AlertsList({ alerts }: { alerts: Alert[] }) {
  return (
    <>
      {alerts.length === 0 ? (
        <div className="dim" style={{ padding: "8px 2px", fontSize: 12 }}>현재 발생한 경고가 없습니다.</div>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {alerts.map((a, i) => (
            <li key={i} style={{
              fontSize: 12, padding: "8px 10px", borderRadius: 6,
              background: a.severity === "danger" ? "var(--danger-soft)" : "color-mix(in srgb, var(--amber) 12%, transparent)",
              borderLeft: `3px solid ${a.severity === "danger" ? "var(--danger)" : "var(--amber)"}`,
            }}>
              {a.severity === "danger" ? "🔴" : "⚠️"} {a.message}
            </li>
          ))}
        </ul>
      )}
      <div className="note" style={{ marginTop: 8, marginBottom: 0, fontSize: 10.5 }}>
        ※ 발생 조건 — ① 외부실패비용(EF) 비중 누적 30% 초과 ② 매출 대비 실패비용(IF+EF) 비율이 연간 목표 초과 ③ 목표 달성률 100% 미만
      </div>
    </>
  );
}

function TaskTop5Table({ rows }: { rows: TaskRow[] }) {
  return (
    <div style={{ overflow: "auto" }}>
      <table className="ct" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr>{["과제명", "분류", "책임자", "기한", "진행률"].map((h) => <th key={h} style={{ ...miniTh, textAlign: h === "진행률" ? "right" : "left" }}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={5} className="dim" style={{ padding: 12, textAlign: "center" }}>등록된 과제가 없습니다</td></tr>
          ) : rows.map((t) => (
            <tr key={t.id}>
              <td style={miniTd}>{t.title}</td>
              <td style={miniTd}>{t.category ?? "-"}</td>
              <td style={miniTd}>{t.ownerName}</td>
              <td style={miniTd}>{t.dueDate ?? "-"}</td>
              <td style={{ ...miniTd, textAlign: "right" }}>{t.progressPct}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const miniTh: React.CSSProperties = { position: "sticky", top: 0, background: "var(--surface2)", color: "var(--dim)", fontSize: 10.5, fontWeight: 700, padding: "4px 6px", textAlign: "left", borderBottom: "1px solid var(--border)" };
const miniTd: React.CSSProperties = { padding: "4px 6px", borderBottom: "1px solid var(--border)" };

function DetailTable({ rows }: { rows: EntryRow[] }) {
  return (
    <div style={{ maxHeight: 360, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
      <table className="ct" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr>
            {["발생일", "부서", "분류", "Code", "항목", "상세내용", "인건비", "합계(천원)"].map((h) => (
              <th key={h} style={{ position: "sticky", top: 0, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", textAlign: h === "인건비" || h.startsWith("합계") ? "right" : "left", borderBottom: "1px solid var(--border)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={8} className="dim" style={{ padding: 14, textAlign: "center" }}>표시할 데이터가 없습니다</td></tr>
          ) : rows.map((r) => (
            <tr key={r.id}>
              <td style={td}>{r.occurredOn}</td>
              <td style={td}>{r.deptName}</td>
              <td style={td}><span className={`badge b-${r.category.toLowerCase()}`}>{r.category}</span></td>
              <td style={td}>{r.code}</td>
              <td style={td}>{r.codeName}</td>
              <td style={{ ...td, maxWidth: 260, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.detail}</td>
              <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmtKw(r.laborCost)}</td>
              <td style={{ ...td, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtKw(r.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const td: React.CSSProperties = { padding: "4px 8px", borderBottom: "1px solid var(--border)" };
