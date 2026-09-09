/**
 * components/analytics/ReportScreen.tsx  — 화면 report(월간 리포트, MANAGER)
 * 역할: /api/report/monthly → 분류별 요약표(금월/누적/목표)·KPI·전월대비·상위 비용 Top10 + Export(3시트)
 * 연결: /api/report/monthly(+/export) / lib/ui/cat
 * ✅할것: 데이터는 서버 계산 API만, 월 선택, Export 서버 xlsx
 * ⛔말것: 계산 재구현 금지(표는 서버 값 그대로)
 * 최근변경: 2026-08-24 상단 KPI 카드(금월Q-cost/전월/실패비용비율/총품질비용비율/목표달성률) 소수점 자리수를 HomeDashboard와 동일하게 통일
 *           (금액 소수1자리, failureRatio 소수2자리, totalRatio·achievement 소수1자리) — 분류별 요약 표는 변경 없음
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import MonthPicker from "@/components/common/MonthPicker";
import { CATS, CAT_LABEL } from "@/lib/ui/cat";

interface Sums { A: number; P: number; IF: number; EF: number; total: number; ratio: Sums }
interface Dash {
  month: Sums; cumulative: Sums;
  target: { amounts: Sums; ratioPct: Sums };
  kpi: { failureRatio: number; totalRatio: number; achievement: number };
}
interface Top { occurredOn: string; deptName: string; category: string; code: string; codeName: string; detail: string; total: number }
interface Report { dashboard: Dash; top: Top[]; momCompare: { prevYearMonth: string | null; prevTotal: number | null; currentTotal: number; momPercent: number | null } }
const fmt = (n: number | null) => (n === null || n === undefined ? "-" : n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }));
const fmtKw1 = (n: number | null | undefined) => (n ?? 0).toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function ReportScreen({ plantId }: { plantId: string }) {
  const [yearMonth, setYearMonth] = useState("2026-06");
  const [rep, setRep] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const r = await fetch(`/api/report/monthly?plantId=${plantId}&yearMonth=${yearMonth}`);
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message);
      setRep(j.data);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [plantId, yearMonth]);
  useEffect(() => { load(); }, [load]);

  const d = rep?.dashboard;
  return (
    <>
      <ActionBar title="월간 리포트" sub="분석 › report · MANAGER" help="report">
        <MonthPicker value={yearMonth} onChange={setYearMonth} />
        <a className="btn export" href={`/api/report/monthly/export?plantId=${plantId}&yearMonth=${yearMonth}`}>⬇ Export</a>
      </ActionBar>
      <div style={{ padding: "12px 14px" }}>
        {err && <div className="banner">⚠ {err}</div>}
        {d && rep && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginBottom: 12 }}>
              <Mini l={`금월(${yearMonth}) Q-cost`} v={fmtKw1(d.month.total)} u="천원" />
              <Mini l="전월대비" v={rep.momCompare.momPercent === null ? "-" : `${rep.momCompare.momPercent.toFixed(1)}%`} s={rep.momCompare.prevYearMonth ? `전월 ${fmtKw1(rep.momCompare.prevTotal)}천원` : "전월 없음"} />
              <Mini l="실패비용 비율" v={`${d.kpi.failureRatio.toFixed(2)}%`} s="(내부실패+외부실패)" tone={FAIL} />
              <Mini l="총품질비용 비율" v={`${d.kpi.totalRatio.toFixed(1)}%`} tone={AMBER} />
              <Mini l="목표 달성률" v={`${d.kpi.achievement.toFixed(1)}%`} tone={OK} />
            </div>

            <div className="card" style={{ padding: "13px 15px", marginBottom: 12 }}>
              <div className="ch-t" style={{ marginBottom: 8 }}>분류별 요약</div>
              <div style={{ overflow: "auto" }}>
                <table className="tbl" style={{ width: "100%", fontSize: 12.5 }}>
                  <thead><tr>{["분류", "금월(천원)", "금월(%)", "누적(천원)", "누적(%)", "목표(천원)", "목표(%)"].map((h, i) => <th key={i} style={{ ...th, textAlign: i === 0 ? "left" : "right" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {CATS.map((c) => (
                      <tr key={c}>
                        <td style={td}><span className={`badge b-${c.toLowerCase()}`}>{CAT_LABEL[c]}</span></td>
                        <td style={{ ...td, ...num }}>{fmt(d.month[c])}</td>
                        <td style={{ ...td, ...num, color: "var(--dim)" }}>{d.month.ratio[c].toFixed(1)}%</td>
                        <td style={{ ...td, ...num }}>{fmt(d.cumulative[c])}</td>
                        <td style={{ ...td, ...num, color: "var(--dim)" }}>{d.cumulative.ratio[c].toFixed(1)}%</td>
                        <td style={{ ...td, ...num }}>{fmt(d.target.amounts[c])}</td>
                        <td style={{ ...td, ...num, color: "var(--dim)" }}>{d.target.ratioPct[c].toFixed(2)}%</td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: 800, background: "var(--surface2)" }}>
                      <td style={td}>합계</td>
                      <td style={{ ...td, ...num }}>{fmt(d.month.total)}</td><td style={{ ...td, ...num }}>100%</td>
                      <td style={{ ...td, ...num }}>{fmt(d.cumulative.total)}</td><td style={{ ...td, ...num }}>100%</td>
                      <td style={{ ...td, ...num }}>{fmt(d.target.amounts.total)}</td><td style={{ ...td, ...num }}>{d.target.ratioPct.total.toFixed(2)}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card" style={{ padding: "13px 15px" }}>
              <div className="ch-t" style={{ marginBottom: 8 }}>상위 비용 건 Top 10 (금월)</div>
              <div style={{ overflow: "auto", maxHeight: 360 }}>
                <table className="tbl" style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr>{["#", "발생일", "부서", "분류", "Code", "항목", "상세", "합계(천원)"].map((h, i) => <th key={i} style={{ ...th, textAlign: i === 7 ? "right" : "left" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {rep.top.length === 0 ? <tr><td colSpan={8} className="dim" style={{ padding: 14, textAlign: "center" }}>금월 데이터 없음</td></tr>
                      : rep.top.map((t, i) => (
                        <tr key={i}>
                          <td style={td}>{i + 1}</td><td style={td}>{t.occurredOn}</td><td style={td}>{t.deptName}</td>
                          <td style={td}><span className={`badge b-${t.category.toLowerCase()}`}>{t.category}</span></td>
                          <td style={td}>{t.code}</td><td style={td}>{t.codeName}</td>
                          <td style={{ ...td, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>{t.detail}</td>
                          <td style={{ ...td, ...num, fontWeight: 700 }}>{fmt(t.total)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="note">※ Export는 3시트(요약·월별추이·건별)로 다운로드됩니다.</div>
          </>
        )}
      </div>
    </>
  );
}

const OK = "#2DD4A7", FAIL = "#FF5A5F", AMBER = "#FFC542";
function Mini({ l, v, u, s, tone }: { l: string; v: string; u?: string; s?: string; tone?: string }) {
  return (
    <div className="card" style={{ borderLeft: `3px solid ${tone ?? "var(--accent)"}`, padding: "11px 13px" }}>
      <div className="dim" style={{ fontSize: 11, fontWeight: 700 }}>{l}</div>
      <div style={{ fontSize: 21, fontWeight: 800, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{v}{u && <span className="dim" style={{ fontSize: 11, marginLeft: 3 }}>{u}</span>}</div>
      {s && <div style={{ fontSize: 10.5, color: "var(--faint)", marginTop: 3 }}>{s}</div>}
    </div>
  );
}
const th: React.CSSProperties = { background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "5px 8px", border: "1px solid var(--border)" };
const td: React.CSSProperties = { padding: "3px 8px", border: "1px solid var(--border)" };
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums" };
