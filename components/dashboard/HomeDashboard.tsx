/**
 * components/dashboard/HomeDashboard.tsx  — 화면 home 인터랙티브 대시보드(Chart.js)
 * 역할: 서버 계산 API(/api/dashboard·/analytics/dept·/cost-entries)를 받아 KPI·월추이·PAF도넛(드릴다운)·부서스택·TOP10·버블·상세표 렌더
 * 연결: /api/dashboard(집계·KPI) · /api/analytics/dept?mode=cum(부서×분류) · /api/cost-entries(원장 행) / lib/calc는 서버에서만 계산
 * ✅할것: 모든 수치는 API에서(계산값 재구현 금지 — TOP10/버블/표는 서버가 준 row.total 그룹핑만), 도넛 클릭→분류/부서 드릴다운(재클릭 해제)
 * ⛔말것: KPI·비율 공식 클라이언트 재구현 금지, localStorage·목업·하드코딩 집계 금지
 * 최근변경: 2026-07-16 기준연월 "전체(연간)" 옵션·최신월 기본·버블 X축 1~12·추이 12틱 고정
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";
import ActionBar from "@/components/frame/ActionBar";
import { cumulativeRows, applyFilters, toggle, topCodes, type DashRow } from "@/lib/dashboard/filter";

Chart.register(...registerables);

const ALL = "ALL"; // 기준연월 "전체(연간)" 센티널 — 해당 연도 전체 데이터 기준
const CAT: Category[] = ["A", "P", "IF", "EF"];
const CAT_LABEL: Record<Category, string> = { A: "평가(A)", P: "예방(P)", IF: "내부실패(IF)", EF: "외부실패(EF)" };
const CAT_COLOR: Record<Category, string> = { A: "#1E6FFF", P: "#2DD4A7", IF: "#FFC542", EF: "#FF5A5F" };

type Category = "A" | "P" | "IF" | "EF";
interface Sums { A: number; P: number; IF: number; EF: number; total: number; ratio?: Sums }
interface DeptRow extends Sums { dept: string }
interface TrendRow extends Sums { yearMonth: string }
interface Dashboard {
  yearMonth: string;
  month: Sums; cumulative: Sums;
  target: { targetSales: number; amounts: Sums; ratioPct: Sums };
  byDept: DeptRow[];
  kpi: { failureRatio: number; totalRatio: number; achievement: number };
  trend: TrendRow[];
}
type EntryRow = DashRow;

const fmtKw = (n: number) => (n ?? 0).toLocaleString("ko-KR", { maximumFractionDigits: 3 });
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
    ])
      .then(([d, dep]) => { setDash(d); setDeptCum(dep.rows); })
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
  const filtered = useMemo(
    () => applyFilters(cumRows, { dept: fDept, category: fCat, code: fCode, search }),
    [cumRows, fDept, fCat, fCode, search],
  );

  const depts = useMemo(() => (deptCum ? deptCum.map((d) => d.dept) : []), [deptCum]);
  const codes = useMemo(() => [...new Set(cumRows.map((r) => r.code))].sort(), [cumRows]);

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
              <Kpi label={isAll ? `연간 누적 (${year})` : `누적 Q-cost (~${yearMonth})`} value={`${fmtKw(dash.cumulative.total)}`} unit="천원" />
              <Kpi label={isAll ? "연간 합계" : "금월 Q-cost"} value={fmtKw(isAll ? dash.cumulative.total : dash.month.total)} unit="천원" tone="a" />
              <Kpi label="매출 대비 실패비용 비율" value={fmtPct(dash.kpi.failureRatio)} tone="r" sub={`목표 0.25% 이내`} />
              <Kpi label="매출 대비 총품질비용 비율" value={fmtPct(dash.kpi.totalRatio)} tone="y" sub="목표 1% 이내" />
              <Kpi label="목표 달성률" value={`${dash.kpi.achievement}`} unit="%" tone="g" />
            </div>

            {/* 월별 추이 콤보 */}
            <Card title="월별 Q-cost 추이 · 실패비용 비중" sub="막대=분류별 월간 비용(좌축) · 선=실패비용 비중 %(우축)">
              <TrendChart trend={dash.trend} tick={themeTick} height={260} />
            </Card>

            {/* 도넛 2종 (드릴다운) */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }} className="grid-charts">
              <Card title="분류별 구성비 (누적)" sub="PAF 구조 — 조각 클릭 → 분류 필터 (재클릭 해제)">
                <DonutChart
                  labels={CAT.map((c) => CAT_LABEL[c])}
                  values={CAT.map((c) => dash.cumulative[c])}
                  colors={CAT.map((c) => CAT_COLOR[c])}
                  tick={themeTick} height={230}
                  activeIndex={fCat ? CAT.indexOf(fCat) : -1}
                  onSlice={(i) => setFCat((cur) => toggle(cur, CAT[i]))}
                />
              </Card>
              <Card title="부서별 구성비 (누적)" sub="발생 부서 — 조각 클릭 → 부서 필터">
                <DonutChart
                  labels={(deptCum ?? []).map((d) => d.dept)}
                  values={(deptCum ?? []).map((d) => d.total)}
                  colors={(deptCum ?? []).map((_, i) => cssVarPalette(i))}
                  tick={themeTick} height={230}
                  activeIndex={fDept ? depts.indexOf(fDept) : -1}
                  onSlice={(i) => setFDept((cur) => toggle(cur, depts[i]))}
                />
              </Card>
            </div>

            {/* 부서×분류 스택 · TOP10 · 버블 */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 12 }} className="grid-charts">
              <Card title="부서 × 분류 비용 (누적)" sub="부서별 비용 구조 (스택)">
                <DeptStackChart rows={deptCum ?? []} tick={themeTick} height={220} />
              </Card>
              <Card title="Code별 TOP 10" sub="비용이 집중된 항목 (필터 반영)">
                <TopCodeChart rows={filtered} tick={themeTick} height={220} />
              </Card>
              <Card title="건별 분포 (월 × 금액)" sub="고액 건 탐지 — 크기=금액">
                <BubbleChart rows={filtered} tick={themeTick} height={220} />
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

// ── 팔레트(부서) ─────────────────────────────────────
function cssVarPalette(i: number): string {
  const pal = ["#1E6FFF", "#2DD4A7", "#FFC542", "#FF5A5F", "#8B5CF6", "#38BDF8", "#A3E635", "#FB923C"];
  return pal[i % pal.length];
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
function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: "13px 15px 9px" }}>
      <div className="ch-t" style={{ fontSize: 13.5, fontWeight: 800 }}>{title}</div>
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
          ...CAT.map((c) => ({ label: CAT_LABEL[c], data: trend.map((t) => t[c]), backgroundColor: CAT_COLOR[c], stack: "s", yAxisID: "y", borderRadius: 2 })),
          { type: "line" as const, label: "실패비중 %", data: failLine, borderColor: cssVar("--danger"), backgroundColor: cssVar("--danger"), yAxisID: "y1", tension: 0.3, pointRadius: 2 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: cssVar("--dim"), font: { size: 11 } } } },
        scales: {
          x: { stacked: true, ticks: { color: cssVar("--dim"), autoSkip: false, maxRotation: 0 }, grid: { color: cssVar("--border") } },
          y: { stacked: true, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } },
          y1: { position: "right", ticks: { color: cssVar("--danger"), callback: (v) => `${v}%` }, grid: { drawOnChartArea: false } },
        },
      },
    };
  }, [trend, tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

function DonutChart({ labels, values, colors, tick, height, activeIndex, onSlice }: {
  labels: string[]; values: number[]; colors: string[]; tick: number; height: number; activeIndex: number; onSlice: (i: number) => void;
}) {
  const ref = useChart(() => ({
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data: values, backgroundColor: colors,
        borderColor: cssVar("--surface"), borderWidth: 2,
        offset: values.map((_, i) => (i === activeIndex ? 12 : 0)),
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: "62%",
      onClick: (_e, els) => { if (els.length) onSlice(els[0].index); },
      plugins: { legend: { position: "bottom", labels: { color: cssVar("--dim"), font: { size: 11 }, boxWidth: 10 } } },
    },
  }), [labels.join(), values.join(), colors.join(), activeIndex, tick]);
  return <div style={{ height, cursor: "pointer" }}><canvas ref={ref} /></div>;
}

function DeptStackChart({ rows, tick, height }: { rows: DeptRow[]; tick: number; height: number }) {
  const ref = useChart(() => ({
    type: "bar",
    data: {
      labels: rows.map((r) => r.dept),
      datasets: CAT.map((c) => ({ label: CAT_LABEL[c], data: rows.map((r) => r[c]), backgroundColor: CAT_COLOR[c], stack: "s", borderRadius: 2 })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: cssVar("--dim"), font: { size: 10 }, boxWidth: 10 } } },
      scales: { x: { stacked: true, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } }, y: { stacked: true, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } } },
    },
  }), [JSON.stringify(rows), tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

function TopCodeChart({ rows, tick, height }: { rows: EntryRow[]; tick: number; height: number }) {
  const ref = useChart(() => {
    const top = topCodes(rows, 10);
    return {
      type: "bar",
      data: { labels: top.map((t) => t.label.slice(0, 22)), datasets: [{ label: "합계(천원)", data: top.map((t) => t.sum), backgroundColor: cssVar("--accent"), borderRadius: 3 }] },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } }, y: { ticks: { color: cssVar("--dim"), font: { size: 10 } }, grid: { display: false } } },
      },
    };
  }, [JSON.stringify(rows.map((r) => [r.code, r.total])), tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

function BubbleChart({ rows, tick, height }: { rows: EntryRow[]; tick: number; height: number }) {
  const ref = useChart(() => {
    const maxT = Math.max(1, ...rows.map((r) => r.total));
    const data = rows.map((r) => ({
      x: parseInt(r.yearMonth.slice(5, 7), 10),
      y: r.total,
      r: 4 + (r.total / maxT) * 18,
      _cat: r.category,
    }));
    return {
      type: "bubble",
      data: { datasets: [{ label: "건별", data, backgroundColor: data.map((d) => `${CAT_COLOR[d._cat as Category]}bb`) }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            title: { display: true, text: "월", color: cssVar("--dim") },
            min: 0.5, max: 12.5,
            // 정수 1~12에만 눈금 고정(0.5·12.5 등 반정수 라벨 제거 — 빈 라벨 잔상 없음)
            afterBuildTicks: (axis) => { axis.ticks = Array.from({ length: 12 }, (_, i) => ({ value: i + 1 })); },
            ticks: { callback: (v) => `${v}월`, color: cssVar("--dim") },
            grid: { color: cssVar("--border") },
          },
          y: { title: { display: true, text: "금액(천원)", color: cssVar("--dim") }, ticks: { color: cssVar("--dim") }, grid: { color: cssVar("--border") } },
        },
      },
    };
  }, [JSON.stringify(rows.map((r) => [r.yearMonth, r.total, r.category])), tick]);
  return <div style={{ height }}><canvas ref={ref} /></div>;
}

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
