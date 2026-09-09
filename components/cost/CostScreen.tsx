/**
 * components/cost/CostScreen.tsx  — 화면 cost(품질비용 입력) 인라인 편집 그리드 + Import
 * 역할: 월별 원장 조회/신규추가/인라인수정/삭제(POST·PATCH·DELETE) + ImportZone→모달. 인건비·합계는 계산열(표시)
 * 연결: /api/cost-entries(GET·POST)·[id](PATCH·DELETE)·import / /api/departments·/api/codes·/api/product-groups·/api/paf-structure-codes(드롭다운) / lib/calc/formulas(표시 계산)
 * ✅할것: 저장=신규 POST + 수정 PATCH 일괄→재조회, 필수 검증, 계산필드 전송 금지. 삭제는 권한(EDITOR 자부서)·마감월 사전 게이팅
 * ⛔말것: 인건비/합계 저장 금지(GET 계산), localStorage·목업 금지. 서버 가드(403/423) 우회 금지(화면은 사전 안내만)
 * 최근변경: 2026-08-24 대시보드 확장 Phase B — 제품군·PAF 구조분류(문제/영역/고장) 선택 컬럼 4개 추가(전부 선택 입력)
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ActionBar from "@/components/frame/ActionBar";
import MonthPicker from "@/components/common/MonthPicker";
import ImportModal from "@/components/cost/ImportModal";
import { laborCost, entryTotal, type Category } from "@/lib/calc/formulas";
import type { Role } from "@/lib/session";

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3 };

interface Dept { id: string; name: string }
interface Code { id: string; code: string; category: Category; name: string }
interface ProductGroup { id: string; code: string; name: string }
interface PafCode { id: string; dimension: "PROBLEM" | "AREA" | "FAILURE"; code: string; name: string }
interface EditRow {
  key: string; id?: string; _new?: boolean; _dirty?: boolean;
  deptId: string; codeId: string; occurredOn: string; detail: string;
  hours: string; headcount: string; rate: string;
  materialCost: string; outsourceCost: string; travelCost: string; feeCost: string; disposalCost: string; etcCost: string;
  productGroupId: string; pafProblemId: string; pafAreaId: string; pafFailureId: string;
}

const COST_KEYS = ["materialCost", "outsourceCost", "travelCost", "feeCost", "disposalCost", "etcCost"] as const;
const nOrNull = (s: string): number | null => (s.trim() === "" ? null : Number(s));
const nCost = (s: string): number => (s.trim() === "" ? 0 : Number(s));
const s = (v: number | null): string => (v === null || v === undefined ? "" : String(v));
let keySeq = 0;
const newKey = () => `k${++keySeq}`;

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = await r.json();
  if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
  return j.data as T;
}

export default function CostScreen({
  plantId, role, deptId, closedMonths,
}: {
  plantId: string; role: Role; deptId: string | null; closedMonths: string[];
}) {
  const [depts, setDepts] = useState<Dept[]>([]);
  const [codes, setCodes] = useState<Code[]>([]);
  const [productGroups, setProductGroups] = useState<ProductGroup[]>([]);
  const [pafCodes, setPafCodes] = useState<PafCode[]>([]);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [yearMonth, setYearMonth] = useState("2026-06");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const codeById = useMemo(() => new Map(codes.map((c) => [c.id, c])), [codes]);
  const deptById = useMemo(() => new Map(depts.map((d) => [d.id, d.name])), [depts]);
  const problems = useMemo(() => pafCodes.filter((c) => c.dimension === "PROBLEM"), [pafCodes]);
  const areas = useMemo(() => pafCodes.filter((c) => c.dimension === "AREA"), [pafCodes]);
  const failures = useMemo(() => pafCodes.filter((c) => c.dimension === "FAILURE"), [pafCodes]);
  const isMonthClosed = closedMonths.includes(yearMonth);

  /** 저장된 행 삭제 가능 여부(권한 부서 스코프). MANAGER↑ 전체, EDITOR 자기부서만. */
  const deptWritable = (rowDeptId: string): boolean => {
    if (RANK[role] >= RANK.MANAGER) return true;
    if (role === "EDITOR") return !!deptId && rowDeptId === deptId;
    return false; // VIEWER
  };
  /** 삭제 버튼 사유(비활성 시 툴팁). null이면 활성. */
  const deleteBlockReason = (r: EditRow): string | null => {
    if (r._new) return null; // 신규는 즉시 제거(API 없음)
    if (isMonthClosed) return "마감월은 삭제할 수 없습니다 (재오픈 후 가능)";
    if (!deptWritable(r.deptId)) return "자기 부서 행만 삭제할 수 있습니다 (EDITOR)";
    return null;
  };

  const loadEntries = useCallback(async () => {
    setErr(null);
    try {
      const d = await getJson<{ rows: ServerRow[] }>(`/api/cost-entries?plantId=${plantId}&yearMonth=${yearMonth}`);
      setRows(d.rows.map(toEdit));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [plantId, yearMonth]);

  useEffect(() => {
    Promise.all([
      getJson<{ departments: Dept[] }>("/api/departments"),
      getJson<{ codes: Code[] }>("/api/codes"),
      getJson<{ productGroups: ProductGroup[] }>("/api/product-groups"),
      getJson<{ pafStructureCodes: PafCode[] }>("/api/paf-structure-codes"),
    ])
      .then(([dp, cd, pg, pf]) => { setDepts(dp.departments); setCodes(cd.codes); setProductGroups(pg.productGroups); setPafCodes(pf.pafStructureCodes); })
      .catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => { loadEntries(); }, [loadEntries]);

  function patch(key: string, field: keyof EditRow, value: string) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, _dirty: !r._new } : r)));
  }

  function addRow() {
    setRows((rs) => [
      ...rs,
      {
        key: newKey(), _new: true,
        deptId: depts[0]?.id ?? "", codeId: codes[0]?.id ?? "",
        occurredOn: `${yearMonth}-01`, detail: "",
        hours: "", headcount: "", rate: "",
        materialCost: "", outsourceCost: "", travelCost: "", feeCost: "", disposalCost: "", etcCost: "",
        productGroupId: "", pafProblemId: "", pafAreaId: "", pafFailureId: "",
      },
    ]);
  }

  async function removeRow(row: EditRow) {
    // 신규(미저장) 행: 즉시 제거 (API 호출 없음)
    if (row._new) { setRows((rs) => rs.filter((r) => r.key !== row.key)); return; }
    // 화면 사전 게이팅(서버 403/423가 최종 가드)
    const blocked = deleteBlockReason(row);
    if (blocked) { setErr(blocked); return; }

    const deptName = deptById.get(row.deptId) ?? row.deptId;
    const total = fmt(rowTotal(row));
    if (!confirm(`삭제하시겠습니까? — ${row.occurredOn} ${deptName} ${row.detail || "(상세 없음)"} ${total}천원`)) return;

    setErr(null); setMsg(null);
    try {
      const r = await fetch(`/api/cost-entries/${row.id}`, { method: "DELETE" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error?.message ?? "삭제 실패");
      setRows((rs) => rs.filter((r2) => r2.key !== row.key)); // 제거 → 하단 합계 자동 재계산
      setMsg(`삭제되었습니다 — ${deptName} ${total}천원`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  function bodyOf(r: EditRow) {
    return {
      deptId: r.deptId, codeId: r.codeId, occurredOn: r.occurredOn, detail: r.detail,
      hours: nOrNull(r.hours), headcount: nOrNull(r.headcount), rate: nOrNull(r.rate),
      materialCost: nCost(r.materialCost), outsourceCost: nCost(r.outsourceCost), travelCost: nCost(r.travelCost),
      feeCost: nCost(r.feeCost), disposalCost: nCost(r.disposalCost), etcCost: nCost(r.etcCost),
      productGroupId: r.productGroupId || null, pafProblemId: r.pafProblemId || null,
      pafAreaId: r.pafAreaId || null, pafFailureId: r.pafFailureId || null,
    };
  }

  async function save() {
    setBusy(true); setErr(null); setMsg(null);
    const news = rows.filter((r) => r._new);
    const edits = rows.filter((r) => !r._new && r._dirty && r.id);
    const invalid = [...news, ...edits].find((r) => !r.deptId || !r.codeId || !/^\d{4}-\d{2}-\d{2}$/.test(r.occurredOn));
    if (invalid) { setErr("부서·Code·발생일(YYYY-MM-DD)은 필수입니다"); setBusy(false); return; }
    try {
      for (const r of news) {
        const res = await fetch("/api/cost-entries", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plantId, ...bodyOf(r) }),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`신규 저장 실패: ${j.error?.message}`);
      }
      for (const r of edits) {
        const res = await fetch(`/api/cost-entries/${r.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyOf(r)),
        });
        const j = await res.json();
        if (!j.ok) throw new Error(`수정 저장 실패: ${j.error?.message}`);
      }
      setMsg(`저장 완료 — 신규 ${news.length} · 수정 ${edits.length}`);
      await loadEntries();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const dirtyCount = rows.filter((r) => r._new || r._dirty).length;

  return (
    <>
      <ActionBar title="품질비용 입력" sub="입력 › cost · EDITOR" help="cost">
        <MonthPicker value={yearMonth} onChange={setYearMonth} />
        <button className="btn" onClick={() => setImporting(true)}>⬆ Import</button>
        <a className="btn export" href={`/api/cost-entries/export?plantId=${plantId}&yearMonth=${yearMonth}`}>⬇ Export</a>
        <button className="btn primary" onClick={save} disabled={busy || dirtyCount === 0}>
          💾 저장{dirtyCount ? ` (${dirtyCount})` : ""}
        </button>
      </ActionBar>

      <div style={{ padding: "12px 14px" }}>
        <div className="import-zone" onClick={() => setImporting(true)} style={{ cursor: "pointer", marginTop: 0 }}>
          ⬆ v7 엑셀을 Import하려면 클릭 — 미리보기 후 저장(멱등: 파일에 있는 월만 교체)
        </div>

        {(msg || err) && (
          <div className={err ? "banner" : "note"} style={{ marginTop: 10, ...(err ? {} : { color: "var(--ok)", fontWeight: 700 }) }}>
            {err ? `⚠ ${err}` : `✓ ${msg}`}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0 8px" }}>
          <button className="btn" onClick={addRow}>＋ 행 추가</button>
          {isMonthClosed && <span className="badge b-warn" style={{ height: 22 }}>🔒 {yearMonth} 마감 — 삭제·수정 불가</span>}
          <span className="dim" style={{ fontSize: 12, marginLeft: "auto" }}>
            {yearMonth} · {rows.length}건 · 합계 {rows.reduce((a, r) => a + rowTotal(r), 0).toLocaleString("ko-KR", { maximumFractionDigits: 3 })}천원
          </span>
        </div>

        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="tbl" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
            <thead>
              <tr>
                {["", "발생일", "부서", "Code", "분류", "항목", "상세내용", "시간", "인원", "임률", "인건비", "자재", "외주", "출장", "수수료", "폐기", "기타", "합계", "제품군", "P 문제", "A 영역", "F 고장"].map((h, i) => (
                  <th key={i} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={22} className="dim" style={{ padding: 16, textAlign: "center" }}>{yearMonth} 데이터가 없습니다. [＋ 행 추가] 또는 [Import]</td></tr>
              ) : rows.map((r) => {
                const code = codeById.get(r.codeId);
                return (
                  <tr key={r.key} style={r._new ? { background: "color-mix(in srgb, var(--ok) 8%, transparent)" } : r._dirty ? { background: "color-mix(in srgb, var(--amber) 10%, transparent)" } : undefined}>
                    <td style={td}>{(() => {
                      const reason = deleteBlockReason(r);
                      return (
                        <button
                          className="btn"
                          style={miniBtn}
                          onClick={() => removeRow(r)}
                          disabled={reason !== null}
                          title={reason ?? (r._new ? "행 제거" : "삭제")}
                        >🗑</button>
                      );
                    })()}</td>
                    <td style={td}><input style={inp(96)} value={r.occurredOn} onChange={(e) => patch(r.key, "occurredOn", e.target.value)} placeholder="YYYY-MM-DD" /></td>
                    <td style={td}>
                      <select style={inp(78)} value={r.deptId} onChange={(e) => patch(r.key, "deptId", e.target.value)}>
                        {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </td>
                    <td style={td}>
                      <select style={inp(150)} value={r.codeId} onChange={(e) => patch(r.key, "codeId", e.target.value)}>
                        {codes.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
                      </select>
                    </td>
                    <td style={td}>{code && <span className={`badge b-${code.category.toLowerCase()}`}>{code.category}</span>}</td>
                    <td style={{ ...td, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", color: "var(--dim)" }}>{code?.name}</td>
                    <td style={td}><input style={inp(180)} value={r.detail} onChange={(e) => patch(r.key, "detail", e.target.value)} /></td>
                    <td style={td}><input style={inpN} value={r.hours} onChange={(e) => patch(r.key, "hours", e.target.value)} /></td>
                    <td style={td}><input style={inpN} value={r.headcount} onChange={(e) => patch(r.key, "headcount", e.target.value)} /></td>
                    <td style={td}><input style={inpN} value={r.rate} onChange={(e) => patch(r.key, "rate", e.target.value)} /></td>
                    <td style={{ ...td, ...calcCell }}>{fmt(laborCost(nOrNull(r.hours), nOrNull(r.headcount), nOrNull(r.rate)))}</td>
                    {COST_KEYS.map((k) => (
                      <td key={k} style={td}><input style={inpN} value={r[k]} onChange={(e) => patch(r.key, k, e.target.value)} /></td>
                    ))}
                    <td style={{ ...td, ...calcCell, fontWeight: 700 }}>{fmt(rowTotal(r))}</td>
                    <td style={td}>
                      <select style={inp(110)} value={r.productGroupId} onChange={(e) => patch(r.key, "productGroupId", e.target.value)}>
                        <option value="">-</option>
                        {productGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </select>
                    </td>
                    <td style={td}>
                      <select style={inp(100)} value={r.pafProblemId} onChange={(e) => patch(r.key, "pafProblemId", e.target.value)}>
                        <option value="">-</option>
                        {problems.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </td>
                    <td style={td}>
                      <select style={inp(100)} value={r.pafAreaId} onChange={(e) => patch(r.key, "pafAreaId", e.target.value)}>
                        <option value="">-</option>
                        {areas.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </td>
                    <td style={td}>
                      <select style={inp(100)} value={r.pafFailureId} onChange={(e) => patch(r.key, "pafFailureId", e.target.value)}>
                        <option value="">-</option>
                        {failures.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="note">※ 인건비·합계는 계산열(입력·저장 안 함) — 저장 후 서버가 재계산해 표시합니다.</div>
      </div>

      {importing && (
        <ImportModal
          plantId={plantId}
          onClose={() => setImporting(false)}
          onImported={(n) => { setImporting(false); setMsg(`Import 완료 — ${n}건 저장`); loadEntries(); }}
        />
      )}
    </>
  );
}

interface ServerRow {
  id: string; deptId: string; codeId: string; occurredOn: string; detail: string;
  hours: number | null; headcount: number | null; rate: number | null;
  materialCost: number; outsourceCost: number; travelCost: number; feeCost: number; disposalCost: number; etcCost: number;
  productGroupId: string | null; pafProblemId: string | null; pafAreaId: string | null; pafFailureId: string | null;
}
const idOrEmpty = (v: string | null): string => v ?? "";
function toEdit(r: ServerRow): EditRow {
  return {
    key: newKey(), id: r.id,
    deptId: r.deptId, codeId: r.codeId, occurredOn: r.occurredOn, detail: r.detail,
    hours: s(r.hours), headcount: s(r.headcount), rate: s(r.rate),
    materialCost: s(r.materialCost), outsourceCost: s(r.outsourceCost), travelCost: s(r.travelCost),
    feeCost: s(r.feeCost), disposalCost: s(r.disposalCost), etcCost: s(r.etcCost),
    productGroupId: idOrEmpty(r.productGroupId), pafProblemId: idOrEmpty(r.pafProblemId),
    pafAreaId: idOrEmpty(r.pafAreaId), pafFailureId: idOrEmpty(r.pafFailureId),
  };
}
function rowTotal(r: EditRow): number {
  return entryTotal({
    category: "A",
    hours: nOrNull(r.hours), headcount: nOrNull(r.headcount), rate: nOrNull(r.rate),
    materialCost: nCost(r.materialCost), outsourceCost: nCost(r.outsourceCost), travelCost: nCost(r.travelCost),
    feeCost: nCost(r.feeCost), disposalCost: nCost(r.disposalCost), etcCost: nCost(r.etcCost),
  });
}
const fmt = (n: number) => (n ? n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }) : "0");

const th: React.CSSProperties = { position: "sticky", top: 0, zIndex: 2, background: "var(--surface2)", color: "var(--dim)", fontSize: 11, fontWeight: 700, padding: "4px 6px", border: "1px solid var(--border)", textAlign: "left" };
const td: React.CSSProperties = { padding: "2px 5px", border: "1px solid var(--border)" };
const calcCell: React.CSSProperties = { textAlign: "right", color: "var(--dim)", background: "var(--surface2)", fontVariantNumeric: "tabular-nums" };
const inp = (w: number): React.CSSProperties => ({ width: w, background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, color: "var(--text)", fontSize: 12, padding: "3px 5px" });
const inpN: React.CSSProperties = { ...inp(62), textAlign: "right" };
const miniBtn: React.CSSProperties = { height: 22, padding: "0 7px", fontSize: 11 };
