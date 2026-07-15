/**
 * app/page.tsx
 * 역할: 화면1 영업·매출 성과 대시보드 — KPI 4종 + 차트 7종 + Import 존 + 미리보기 테이블(화면정의서 §화면1)
 * 연결: GET /api/dashboard(집계)·/api/meta(필터 옵션)·/api/records?limit=20(미리보기) / MappingModal(F1)
 * ✅할것: 필터 변경 시 전체 재조회, 모든 영역 로딩 스켈레톤 유지(화면 예측성), 빈 데이터 안내
 * ⛔말것: 화면에서 재집계·목업데이터 금지(모든 값은 API)
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ChartConfiguration } from "chart.js";
import ActionBar from "@/components/layout/ActionBar";
import { DATA_CHANGED_EVENT } from "@/components/layout/Sidebar";
import KpiCard from "@/components/dashboard/KpiCard";
import ChartCard, { type ThemeColorSet } from "@/components/dashboard/ChartCard";
import ImportZone from "@/components/import/ImportZone";
import MappingModal from "@/components/import/MappingModal";
import DataTable from "@/components/table/DataTable";
import { buildRecordColumns, formatRecordCell } from "@/components/table/recordColumns";
import type { DashboardData } from "@/lib/agg";
import type { MetaResponse, RecordsResponse } from "@/lib/types";
import { fmtMoney, fmtMoneyAxis, fmtPct, fmtInt } from "@/lib/format";

interface Filters {
  year: string;
  region: string;
  category: string;
}

const MONTH_LABELS = Array.from({ length: 12 }, (_, i) => `${i + 1}월`);

function qs(f: Filters): string {
  return new URLSearchParams({
    year: f.year,
    region: f.region,
    category: f.category,
  }).toString();
}

export default function DashboardPage() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [filters, setFilters] = useState<Filters>({
    year: "all",
    region: "all",
    category: "all",
  });
  const [data, setData] = useState<DashboardData | null>(null);
  const [yoy, setYoy] = useState<{ rev: number; op: number; label: string } | null>(null);
  const [preview, setPreview] = useState<RecordsResponse | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setData(null);
    setPreview(null);
    setYoy(null);
    try {
      const [metaRes, dashRes, prevRes] = await Promise.all([
        fetch("/api/meta").then((r) => r.json()) as Promise<MetaResponse>,
        fetch(`/api/dashboard?${qs(filters)}`).then((r) => r.json()) as Promise<DashboardData>,
        fetch("/api/records?limit=20&sort=createdAt&dir=desc").then((r) =>
          r.json()
        ) as Promise<RecordsResponse>,
      ]);
      setMeta(metaRes);
      setData(dashRes);
      setPreview(prevRes);

      // 전년 대비: 전체 선택 시 최근 2개 연도, 연도 선택 시 (선택, 선택-1)
      const years = metaRes.years ?? [];
      let cur: number | undefined;
      let prev: number | undefined;
      if (filters.year === "all") {
        cur = years[years.length - 1];
        prev = years[years.length - 2];
      } else {
        cur = Number(filters.year);
        prev = years.includes(cur - 1) ? cur - 1 : undefined;
      }
      if (cur !== undefined && prev !== undefined) {
        const [dc, dp] = (await Promise.all([
          fetch(`/api/dashboard?${qs({ ...filters, year: String(cur) })}`).then((r) => r.json()),
          fetch(`/api/dashboard?${qs({ ...filters, year: String(prev) })}`).then((r) => r.json()),
        ])) as [DashboardData, DashboardData];
        if (dp.rev > 0) {
          setYoy({
            rev: ((dc.rev - dp.rev) / dp.rev) * 100,
            op: dp.op > 0 ? ((dc.op - dp.op) / dp.op) * 100 : 0,
            label: `'${String(cur).slice(2)}/'${String(prev).slice(2)}`,
          });
        }
      }
    } catch {
      setError("데이터를 불러오지 못했습니다.");
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const h = () => load();
    window.addEventListener(DATA_CHANGED_EVENT, h);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, h);
  }, [load]);

  /* ── 차트 build (테마 색은 ChartCard가 주입) ───────────── */
  const monthlyBuild = useMemo(() => {
    if (!data) return null;
    return (c: ThemeColorSet) =>
      ({
        type: "bar",
        data: {
          labels: MONTH_LABELS,
          datasets: [
            {
              type: "bar",
              label: "매출",
              data: data.monthly.map((m) => m[0]),
              backgroundColor: c.blue,
              borderRadius: 4,
            },
            {
              type: "line",
              label: "영업이익",
              data: data.monthly.map((m) => m[1]),
              borderColor: c.green,
              backgroundColor: c.green,
              tension: 0.3,
              pointRadius: 2,
            },
          ],
        },
        options: {
          scales: { y: { ticks: { callback: (v) => fmtMoneyAxis(Number(v)) } } },
          plugins: {
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${fmtMoney(Number(ctx.parsed.y))}`,
              },
            },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const regionBuild = useMemo(() => {
    if (!data) return null;
    const entries = Object.entries(data.region).sort((a, b) => b[1] - a[1]);
    return (c: ThemeColorSet) =>
      ({
        type: "doughnut",
        data: {
          labels: entries.map(([k]) => k),
          datasets: [
            {
              data: entries.map(([, v]) => v),
              backgroundColor: entries.map((_, i) => c.palette[i % c.palette.length]),
              borderWidth: 0,
            },
          ],
        },
        options: {
          cutout: "62%",
          plugins: {
            tooltip: {
              callbacks: { label: (ctx) => `${ctx.label}: ${fmtMoney(Number(ctx.parsed))}` },
            },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const categoryBuild = useMemo(() => {
    if (!data) return null;
    const entries = Object.entries(data.category).sort((a, b) => b[1] - a[1]);
    return (c: ThemeColorSet) =>
      ({
        type: "bar",
        data: {
          labels: entries.map(([k]) => k),
          datasets: [
            {
              label: "매출",
              data: entries.map(([, v]) => v),
              backgroundColor: c.blue,
              borderRadius: 4,
            },
          ],
        },
        options: {
          scales: { y: { ticks: { callback: (v) => fmtMoneyAxis(Number(v)) } } },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (ctx) => fmtMoney(Number(ctx.parsed.y)) } },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const topBuild = useMemo(() => {
    if (!data) return null;
    return (c: ThemeColorSet) =>
      ({
        type: "bar",
        data: {
          labels: data.top.map(([name]) => name),
          datasets: [
            {
              label: "매출",
              data: data.top.map(([, v]) => v),
              backgroundColor: c.green,
              borderRadius: 4,
            },
          ],
        },
        options: {
          indexAxis: "y",
          scales: { x: { ticks: { callback: (v) => fmtMoneyAxis(Number(v)) } } },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (ctx) => fmtMoney(Number(ctx.parsed.x)) } },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const channelBuild = useMemo(() => {
    if (!data) return null;
    const channels = Object.keys(data.channel);
    const custTypes = [...new Set(channels.flatMap((ch) => Object.keys(data.channel[ch])))];
    return (c: ThemeColorSet) =>
      ({
        type: "bar",
        data: {
          labels: channels,
          datasets: custTypes.map((ct, i) => ({
            label: ct,
            data: channels.map((ch) => data.channel[ch][ct] ?? 0),
            backgroundColor: c.palette[i % c.palette.length],
            borderRadius: 3,
          })),
        },
        options: {
          scales: {
            x: { stacked: true },
            y: { stacked: true, ticks: { callback: (v) => fmtMoneyAxis(Number(v)) } },
          },
          plugins: {
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${fmtMoney(Number(ctx.parsed.y))}`,
              },
            },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const repsBuild = useMemo(() => {
    if (!data) return null;
    return (c: ThemeColorSet) =>
      ({
        type: "bar",
        data: {
          labels: data.reps.map(([name]) => name),
          datasets: [
            {
              label: "매출",
              data: data.reps.map(([, rev]) => rev),
              backgroundColor: c.blue,
              borderRadius: 3,
            },
            {
              label: "영업이익",
              data: data.reps.map(([, , op]) => op),
              backgroundColor: c.green,
              borderRadius: 3,
            },
          ],
        },
        options: {
          indexAxis: "y",
          scales: { x: { ticks: { callback: (v) => fmtMoneyAxis(Number(v)) } } },
          plugins: {
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${fmtMoney(Number(ctx.parsed.x))}`,
              },
            },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const bubbleBuild = useMemo(() => {
    if (!data || data.bubble.length === 0) return data ? bubbleEmpty : null;
    const maxRev = Math.max(...data.bubble.map(([, , , rev]) => rev));
    return (c: ThemeColorSet) =>
      ({
        type: "bubble",
        data: {
          datasets: data.bubble.map(([name, disc, margin, rev], i) => ({
            label: name,
            data: [{ x: disc, y: margin, r: 4 + Math.sqrt(rev / maxRev) * 18 }],
            backgroundColor: c.palette[i % c.palette.length] + "B3",
            borderColor: c.palette[i % c.palette.length],
          })),
        },
        options: {
          scales: {
            x: { title: { display: true, text: "평균 할인율(%)", color: c.dim } },
            y: { title: { display: true, text: "영업이익률(%)", color: c.dim } },
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const [name, disc, margin, rev] = data.bubble[ctx.datasetIndex];
                  return `${name} · 할인 ${fmtPct(disc)} · 이익률 ${fmtPct(margin)} · ${fmtMoney(rev)}`;
                },
              },
            },
          },
        },
      }) as ChartConfiguration;
  }, [data]);

  const previewColumns = useMemo(
    () => buildRecordColumns(preview?.extraKeys ?? []),
    [preview?.extraKeys]
  );

  const margin = data && data.rev > 0 ? (data.op / data.rev) * 100 : null;
  const yoySub = (v: number | undefined, label: string | undefined) =>
    v === undefined || label === undefined
      ? null
      : {
          text: `${label} ${v >= 0 ? "▲" : "▼"} ${Math.abs(v).toFixed(1)}%`,
          tone: v > 0 ? ("up" as const) : v < 0 ? ("down" as const) : ("flat" as const),
        };

  return (
    <div>
      <ActionBar
        title="영업·매출 성과 대시보드"
        exportHref={`/api/export?${qs(filters)}`}
        onImportClick={() => document.querySelector<HTMLElement>(".dropzone")?.click()}
      >
        <select
          className="select"
          value={filters.year}
          onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
        >
          <option value="all">연도: 전체</option>
          {(meta?.years ?? []).map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
        <select
          className="select"
          value={filters.region}
          onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
        >
          <option value="all">지역: 전체</option>
          {(meta?.regions ?? []).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
        >
          <option value="all">분류: 전체</option>
          {(meta?.categories ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </ActionBar>

      {error && (
        <div className="card mb-3 flex items-center gap-3 px-4 py-3" style={{ color: "var(--red)" }}>
          {error}
          <button className="btn" onClick={load}>
            재시도
          </button>
        </div>
      )}

      {data?.count === 0 && (
        <div className="card mb-3 flex items-center gap-3 px-4 py-3">
          <span className="dim">
            데이터가 없습니다 — 엑셀을 Import하면 대시보드가 자동 생성됩니다.
          </span>
          <button
            className="btn btn-primary"
            onClick={() => document.querySelector<HTMLElement>(".dropzone")?.click()}
          >
            ⬆ Import
          </button>
        </div>
      )}

      {/* KPI 카드 4종 */}
      <div className="grid-kpi mb-3 grid grid-cols-4 gap-3">
        <KpiCard
          title="총매출"
          value={data ? fmtMoney(data.rev) : null}
          sub={yoySub(yoy?.rev, yoy?.label)}
        />
        <KpiCard
          title="총영업이익"
          value={data ? fmtMoney(data.op) : null}
          sub={yoySub(yoy?.op, yoy?.label)}
        />
        <KpiCard title="영업이익률" value={data ? (margin === null ? "—" : fmtPct(margin)) : null} />
        <KpiCard title="거래 건수" value={data ? fmtInt(data.count) : null} />
      </div>

      {/* 차트 행1: 월별 콤보(2fr) + 지역 도넛(1fr) */}
      <div className="grid-charts mb-3 grid gap-3" style={{ gridTemplateColumns: "2fr 1fr" }}>
        <ChartCard title="월별 매출·영업이익 추이" build={monthlyBuild} />
        <ChartCard title="지역별 매출 비중" build={regionBuild} />
      </div>
      {/* 행2 */}
      <div className="grid-charts mb-3 grid grid-cols-2 gap-3">
        <ChartCard title="제품분류별 매출" build={categoryBuild} />
        <ChartCard title="매출 TOP 8 제품" build={topBuild} />
      </div>
      {/* 행3 */}
      <div className="grid-charts mb-3 grid grid-cols-2 gap-3">
        <ChartCard title="채널별 영업이익 (고객유형 누적)" build={channelBuild} />
        <ChartCard title="영업담당자 TOP 10" build={repsBuild} />
      </div>
      {/* 행4 */}
      <ChartCard
        title="할인율 vs 영업이익률 (버블=매출)"
        build={bubbleBuild}
        height={260}
        className="mb-3"
      />

      {/* Import 존(테이블 바로 위) + 미리보기 테이블 */}
      <div className="card p-3">
        <div className="mb-2 flex items-center">
          <span className="text-[14.5px] font-semibold">원본 데이터 (최근 20행)</span>
          <Link href="/records" className="btn ml-auto">
            전체 보기 →
          </Link>
        </div>
        <ImportZone onFile={setImportFile} />
        <DataTable
          columns={previewColumns}
          rows={preview?.rows ?? null}
          rowKey={(r) => String(r.id)}
          maxHeight={320}
          renderCell={formatRecordCell}
        />
      </div>

      <MappingModal file={importFile} onClose={() => setImportFile(null)} />
    </div>
  );
}

/** 버블 데이터 0건일 때 빈 차트 유지(자리 예측성) */
const bubbleEmpty = () =>
  ({
    type: "bubble",
    data: { datasets: [] },
    options: { plugins: { legend: { display: false } } },
  }) as ChartConfiguration;
