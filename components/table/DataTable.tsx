/**
 * components/table/DataTable.tsx
 * 역할: 엑셀형 컴팩트 테이블 공용 컴포넌트 — sticky 헤더·격자선·숫자 우측정렬·extraKeys 동적 컬럼(✱)·컬럼 리사이즈(70~130%)
 * 연결: 화면1 미리보기·화면2 데이터 관리 ← GET /api/records
 * ✅할것: 로딩 스켈레톤·빈 상태 문구 자리 항상 유지(화면 예측성), 정렬·선택·셀클릭은 props로 위임
 * ⛔말것: 테이블 내부에서 fetch·집계 금지(표시 전용)
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useRef, useState, type ReactNode } from "react";

export interface DataColumn {
  key: string;
  label: string;
  numeric?: boolean;
  /** extraFields 컬럼 표시(헤더 ✱) */
  extra?: boolean;
  width?: number; // px 기본 폭
}

interface DataTableProps {
  columns: DataColumn[];
  /** null → 로딩 스켈레톤 행 표시 */
  rows: Record<string, unknown>[] | null;
  rowKey: (row: Record<string, unknown>, idx: number) => string | number;
  emptyText?: string;
  maxHeight?: number | string;
  /** 셀 커스텀 렌더(수정 UI 등). 반환 undefined면 기본 텍스트 */
  renderCell?: (row: Record<string, unknown>, col: DataColumn) => ReactNode | undefined;
  /** 지정 시 첫 컬럼에 체크박스 */
  selection?: {
    selected: Set<number>;
    onToggle: (id: number) => void;
    onToggleAll: (ids: number[]) => void;
  };
  onHeaderClick?: (col: DataColumn) => void;
  /** 정렬 표시용 */
  sortState?: { key: string; dir: "asc" | "desc" };
  onCellDoubleClick?: (row: Record<string, unknown>, col: DataColumn) => void;
}

const MIN_SCALE = 0.7;
const MAX_SCALE = 1.3;

export default function DataTable({
  columns,
  rows,
  rowKey,
  emptyText = "엑셀을 Import하면 데이터가 표시됩니다",
  maxHeight = 420,
  renderCell,
  selection,
  onHeaderClick,
  sortState,
  onCellDoubleClick,
}: DataTableProps) {
  // 컬럼 드래그 리사이즈: 기본 폭 대비 70~130%
  const [scales, setScales] = useState<Record<string, number>>({});
  const dragRef = useRef<{ key: string; startX: number; base: number; startScale: number } | null>(null);

  function startResize(e: React.MouseEvent, col: DataColumn) {
    e.preventDefault();
    e.stopPropagation();
    const base = col.width ?? 96;
    dragRef.current = {
      key: col.key,
      startX: e.clientX,
      base,
      startScale: scales[col.key] ?? 1,
    };
    const move = (ev: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const scale = d.startScale + (ev.clientX - d.startX) / d.base;
      setScales((s) => ({
        ...s,
        [d.key]: Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)),
      }));
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  const allIds = (rows ?? []).map((r) => Number(r.id)).filter((n) => Number.isFinite(n));
  const allSelected =
    selection && allIds.length > 0 && allIds.every((id) => selection.selected.has(id));

  return (
    <div className="tbl-wrap" style={{ maxHeight }}>
      <table className="tbl">
        <thead>
          <tr>
            {selection && (
              <th style={{ width: 30 }}>
                <input
                  type="checkbox"
                  checked={!!allSelected}
                  onChange={() => selection.onToggleAll(allIds)}
                />
              </th>
            )}
            {columns.map((col) => {
              const w = Math.round((col.width ?? 96) * (scales[col.key] ?? 1));
              return (
                <th
                  key={col.key}
                  style={{ minWidth: w, maxWidth: w * 2, position: "sticky", cursor: onHeaderClick ? "pointer" : undefined }}
                  onClick={() => onHeaderClick?.(col)}
                  title={col.extra ? "커스텀 컬럼(extraFields)" : undefined}
                >
                  <span className="flex items-center gap-1">
                    {col.label}
                    {col.extra && <span style={{ color: "var(--green)" }}>✱</span>}
                    {sortState?.key === col.key && (
                      <span style={{ color: "var(--blue)" }}>
                        {sortState.dir === "asc" ? "▲" : "▼"}
                      </span>
                    )}
                    <span
                      className="ml-auto inline-block h-4 w-[5px] cursor-col-resize"
                      style={{ borderRight: "2px solid var(--line)" }}
                      onMouseDown={(e) => startResize(e, col)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows === null ? (
            Array.from({ length: 8 }).map((_, i) => (
              <tr key={i}>
                {selection && <td />}
                {columns.map((c) => (
                  <td key={c.key}>
                    <span className="skeleton inline-block h-[13px] w-full" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length + (selection ? 1 : 0)}
                className="dim !py-6 text-center"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={rowKey(row, idx)}>
                {selection && (
                  <td>
                    <input
                      type="checkbox"
                      checked={selection.selected.has(Number(row.id))}
                      onChange={() => selection.onToggle(Number(row.id))}
                    />
                  </td>
                )}
                {columns.map((col) => {
                  const custom = renderCell?.(row, col);
                  const raw = col.extra
                    ? (row.extraFields as Record<string, unknown> | null)?.[col.key]
                    : row[col.key];
                  return (
                    <td
                      key={col.key}
                      className={col.numeric ? "num" : undefined}
                      onDoubleClick={() => onCellDoubleClick?.(row, col)}
                    >
                      {custom !== undefined ? custom : raw == null ? "" : String(raw)}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
