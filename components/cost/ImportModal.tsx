/**
 * components/cost/ImportModal.tsx  — cost 엑셀 Import 모달(F1) — 미리보기(dry-run)→확정
 * 역할: v7 xlsx 드롭 → 서버 dry-run 파싱 미리보기(삽입건수·교체월·반려·경고) → 확정 시 실제 Import(멱등 교체)
 * 연결: POST /api/cost-entries/import(dryRun=1 미리보기 / 확정 저장) / lib/excel 파서는 서버가 수행
 * ✅할것: 확정 전 반드시 미리보기, 반려행 사유·경고 메시지 표시(사용자 수정 유도), 성공 시 onImported로 표 갱신
 * ⛔말것: 클라 파싱/매핑 임의 처리 금지(서버 파서가 정본), 마감월(423)·형식오류(422)는 오류로 표시
 * 최근변경: 2026-08-24 경고(warnings) 상세 테이블 추가 — 시트 불인식(NO_RECOGNIZED_SHEET) 등 경고 원문이 배지 개수만이 아니라 실제 메시지로 보이도록
 */
"use client";

import { useRef, useState } from "react";

interface Preview {
  inserted: number;
  replacedMonths: string[];
  rejected: { sheet: string; row: number; reason: string }[];
  warnings: { sheet: string; row: number; type: string; message: string }[];
}

export default function ImportModal({
  plantId,
  onClose,
  onImported,
}: {
  plantId: string;
  onClose: () => void;
  onImported: (inserted: number) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function post(f: File, dryRun: boolean) {
    const fd = new FormData();
    fd.append("file", f);
    if (plantId) fd.append("plantId", plantId);
    if (dryRun) fd.append("dryRun", "1");
    const r = await fetch("/api/cost-entries/import", { method: "POST", body: fd });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error?.message ?? "요청 실패");
    return j.data as Preview;
  }

  async function choose(f: File) {
    setFile(f);
    setPreview(null);
    setErr(null);
    setBusy(true);
    try {
      setPreview(await post(f, true));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await post(file, false);
      onImported(res.inserted);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div className="card" style={modal} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 800 }}>품질비용 Import (v7 엑셀)</h2>
          <button className="btn" style={{ marginLeft: "auto" }} onClick={onClose}>✕</button>
        </div>

        <div
          className="dropzone"
          style={{ borderColor: drag ? "var(--accent)" : undefined }}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) choose(f); }}
        >
          {file ? `📄 ${file.name}` : "여기로 .xlsx 파일을 끌어놓거나 클릭해 선택하세요"}
          <input ref={inputRef} type="file" accept=".xlsx" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); }} />
        </div>

        {busy && <p className="dim" style={{ marginTop: 10 }}>처리 중…</p>}
        {err && <div className="banner" style={{ margin: "10px 0 0" }}>⚠ {err}</div>}

        {preview && !err && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="badge b-ok" style={{ height: 22 }}>저장 예정 {preview.inserted}건</span>
              <span className="badge b-warn" style={{ height: 22 }}>교체 월 {preview.replacedMonths.join(", ") || "-"}</span>
              {preview.rejected.length > 0 && <span className="badge b-dg" style={{ height: 22 }}>반려 {preview.rejected.length}건</span>}
              {preview.warnings.length > 0 && <span className="badge b-warn" style={{ height: 22 }}>경고 {preview.warnings.length}건</span>}
            </div>
            <p className="dim" style={{ fontSize: 11.5, marginTop: 8 }}>
              ※ 확정 시 <b>교체 월</b>의 기존 품질비용은 파일 내용으로 교체됩니다(멱등). 다른 월은 보존됩니다.
            </p>
            {preview.rejected.length > 0 && (
              <div style={{ marginTop: 8, maxHeight: 160, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
                <table className="tbl" style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr><th style={cellH}>시트</th><th style={cellH}>행</th><th style={cellH}>반려 사유</th></tr></thead>
                  <tbody>
                    {preview.rejected.map((r, i) => (
                      <tr key={i}><td style={cell}>{r.sheet}</td><td style={cell}>{r.row}</td><td style={{ ...cell, color: "var(--danger)" }}>{r.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {preview.warnings.length > 0 && (
              <div style={{ marginTop: 8, maxHeight: 160, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
                <table className="tbl" style={{ width: "100%", fontSize: 12 }}>
                  <thead><tr><th style={cellH}>시트</th><th style={cellH}>행</th><th style={cellH}>경고 내용</th></tr></thead>
                  <tbody>
                    {preview.warnings.map((w, i) => (
                      <tr key={i}><td style={cell}>{w.sheet}</td><td style={cell}>{w.row || "-"}</td><td style={{ ...cell, color: "var(--amber)" }}>{w.message}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 14, justifyContent: "flex-end" }}>
          <button className="btn" onClick={onClose} disabled={busy}>취소</button>
          <button className="btn primary" onClick={confirm} disabled={busy || !preview || !!err}>
            {busy ? "저장 중…" : `DB에 저장${preview ? ` (${preview.inserted}건)` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

const overlay: React.CSSProperties = { position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 };
const modal: React.CSSProperties = { width: 640, maxWidth: "100%", maxHeight: "90vh", overflow: "auto", padding: "16px 18px" };
const cellH: React.CSSProperties = { padding: "4px 8px", background: "var(--surface2)", color: "var(--dim)", fontSize: 11, textAlign: "left", position: "sticky", top: 0 };
const cell: React.CSSProperties = { padding: "3px 8px", borderTop: "1px solid var(--border)" };
