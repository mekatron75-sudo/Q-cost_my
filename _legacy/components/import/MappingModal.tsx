/**
 * components/import/MappingModal.tsx
 * 역할: 화면3 Import 컬럼 매핑 모달(F1) — ①파일 정보 ②매핑 테이블+미리보기 5행+프로필 ③DB 저장 실행→결과 요약
 * 연결: POST /api/import, GET·POST /api/mapping-profiles / lib/excel.ts(클라 파싱·자동매핑)
 * ✅할것: 필수 4필드(주문ID·주문일자·판매수량·단가) 미매핑 시 저장 비활성+경고, 완료 시 kpi:data-changed
 * ⛔말것: 여기서 DB 저장 로직·재계산 금지(서버 API 담당), 결과 영역은 실행 전에도 자리 유지
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { parseWorkbook, buildAutoMapping, type ParsedSheet } from "@/lib/excel";
import {
  STANDARD_FIELDS,
  FIELD_LABELS,
  REQUIRED_FIELDS,
  type ColumnMapping,
  type MappingTarget,
} from "@/lib/fields";
import { DATA_CHANGED_EVENT } from "@/components/layout/Sidebar";
import type { ImportResultDto } from "@/lib/types";

interface Profile {
  id: number;
  name: string;
  mapping: ColumnMapping;
}

interface MappingModalProps {
  file: File | null;
  onClose: () => void;
}

export default function MappingModal({ file, onClose }: MappingModalProps) {
  const [parsed, setParsed] = useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [suggested, setSuggested] = useState<string | null>(null);
  const [profileName, setProfileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 파일 변경 시: 클라 파싱 + 자동매핑 + 프로필 자동 제안(F5: 헤더 80% 일치)
  useEffect(() => {
    if (!file) {
      setParsed(null);
      setResult(null);
      setError(null);
      setSuggested(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const buf = await file.arrayBuffer();
        const p = parseWorkbook(buf);
        if (cancelled) return;
        setParsed(p);
        let auto = buildAutoMapping(p.headers);

        const res = await fetch("/api/mapping-profiles");
        const list: Profile[] = res.ok ? await res.json() : [];
        if (cancelled) return;
        setProfiles(list);
        const hit = list.find((pr) => {
          const keys = Object.keys(pr.mapping);
          if (keys.length === 0) return false;
          const matched = keys.filter((k) => p.headers.includes(k)).length;
          return matched / keys.length >= 0.8;
        });
        if (hit) {
          auto = { ...auto };
          for (const h of p.headers) if (hit.mapping[h]) auto[h] = hit.mapping[h];
          setSuggested(hit.name);
        }
        setMapping(auto);
      } catch {
        if (!cancelled) setError("파일을 읽을 수 없습니다. .xlsx 형식을 확인하세요.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file]);

  const mappedFields = useMemo(
    () =>
      new Map(
        Object.entries(mapping)
          .filter(([, m]) => m.target !== "__extra__" && m.target !== "__skip__")
          .map(([col, m]) => [m.target, col])
      ),
    [mapping]
  );
  const missingRequired = REQUIRED_FIELDS.filter((f) => !mappedFields.has(f));
  const duplicated = useMemo(() => {
    const seen = new Map<string, number>();
    for (const { target } of Object.values(mapping))
      if (target !== "__extra__" && target !== "__skip__")
        seen.set(target, (seen.get(target) ?? 0) + 1);
    return [...seen.entries()].filter(([, n]) => n > 1).map(([t]) => t);
  }, [mapping]);
  const canRun = !!parsed && missingRequired.length === 0 && duplicated.length === 0 && !busy;

  function setTarget(col: string, target: string) {
    setMapping((m) => ({ ...m, [col]: { target: target as MappingTarget } }));
  }

  async function applyProfile(name: string) {
    const p = profiles.find((x) => x.name === name);
    if (!p || !parsed) return;
    const next = buildAutoMapping(parsed.headers);
    for (const h of parsed.headers) if (p.mapping[h]) next[h] = p.mapping[h];
    setMapping(next);
  }

  async function saveProfile() {
    if (!profileName.trim()) return;
    try {
      const res = await fetch("/api/mapping-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName.trim(), mapping }),
      });
      if (res.ok) {
        const saved: Profile = await res.json();
        setProfiles((ps) => [saved, ...ps.filter((p) => p.name !== saved.name)]);
        setProfileName("");
      }
    } catch {
      /* 프로필 저장 실패는 Import를 막지 않음 */
    }
  }

  async function run() {
    if (!file || !canRun) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mapping", JSON.stringify(mapping));
      const res = await fetch("/api/import", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error?.message ?? "Import 실패");
      } else {
        setResult(body as ImportResultDto);
        window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
      }
    } catch {
      setError("서버에 연결할 수 없습니다.");
    } finally {
      setBusy(false);
    }
  }

  if (!file) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.55)" }}
    >
      <div className="card flex max-h-[92vh] w-[860px] max-w-full flex-col overflow-hidden">
        {/* ① 파일 정보 */}
        <div className="flex items-center gap-3 border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
          <span className="text-[15px] font-bold">엑셀 Import — 컬럼 매핑</span>
          <span className="dim text-[12px]">
            {file.name} · 시트 {parsed?.sheetName ?? "—"} · {parsed ? `${parsed.rows.length.toLocaleString()}행` : "읽는 중…"}
          </span>
          <button className="btn ml-auto" onClick={onClose}>
            ✕ 닫기
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {/* 프로필 */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="dim text-[12px] font-semibold">매핑 프로필</span>
            <select
              className="select"
              defaultValue=""
              onChange={(e) => e.target.value && applyProfile(e.target.value)}
            >
              <option value="">불러오기…</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
            {suggested && (
              <span className="badge badge-active">자동 제안: {suggested}</span>
            )}
            <input
              className="input w-40"
              placeholder="프로필 이름"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
            />
            <button className="btn" onClick={saveProfile} disabled={!profileName.trim()}>
              프로필 저장
            </button>
          </div>

          {/* ② 매핑 테이블 */}
          <div className="tbl-wrap mb-3" style={{ maxHeight: 260 }}>
            <table className="tbl w-full">
              <thead>
                <tr>
                  <th>엑셀 컬럼</th>
                  <th style={{ width: 220 }}>매핑 대상</th>
                  <th>상태</th>
                  <th>미리보기(1행)</th>
                </tr>
              </thead>
              <tbody>
                {(parsed?.headers ?? []).map((h) => {
                  const t = mapping[h]?.target ?? "__extra__";
                  const isAuto = STANDARD_FIELDS.includes(t as (typeof STANDARD_FIELDS)[number]);
                  const isDup = duplicated.includes(t);
                  return (
                    <tr key={h}>
                      <td className="font-semibold">{h}</td>
                      <td>
                        <select
                          className="select w-full"
                          value={t}
                          onChange={(e) => setTarget(h, e.target.value)}
                        >
                          {STANDARD_FIELDS.map((f) => (
                            <option key={f} value={f}>
                              {FIELD_LABELS[f]}
                            </option>
                          ))}
                          <option value="__extra__">커스텀 컬럼으로 저장</option>
                          <option value="__skip__">제외</option>
                        </select>
                      </td>
                      <td>
                        {isDup ? (
                          <span style={{ color: "var(--red)" }}>중복</span>
                        ) : isAuto ? (
                          <span style={{ color: "var(--green)" }}>✓ 매핑됨</span>
                        ) : t === "__extra__" ? (
                          <span style={{ color: "var(--blue)" }}>✱ 커스텀</span>
                        ) : (
                          <span className="dim">제외</span>
                        )}
                      </td>
                      <td className="dim">
                        {parsed?.rows[0]?.[h] == null ? "" : String(parsed.rows[0][h])}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 미리보기 5행 */}
          <div className="dim mb-1 text-[12px] font-semibold">데이터 미리보기 (5행)</div>
          <div className="tbl-wrap" style={{ maxHeight: 160 }}>
            <table className="tbl">
              <thead>
                <tr>
                  {(parsed?.headers ?? []).map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(parsed?.rows.slice(0, 5) ?? []).map((r, i) => (
                  <tr key={i}>
                    {(parsed?.headers ?? []).map((h) => (
                      <td key={h}>{r[h] == null ? "" : String(r[h])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ③ 실행 + 결과 요약(실행 전에도 자리 유지) */}
        <div className="border-t px-4 py-3" style={{ borderColor: "var(--line)" }}>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" onClick={run} disabled={!canRun}>
              {busy ? "저장 중…" : "DB 저장 실행"}
            </button>
            {missingRequired.length > 0 && (
              <span className="text-[12px]" style={{ color: "var(--red)" }}>
                필수 매핑 누락: {missingRequired.map((f) => FIELD_LABELS[f]).join(", ")}
              </span>
            )}
            {duplicated.length > 0 && (
              <span className="text-[12px]" style={{ color: "var(--red)" }}>
                중복 매핑: {duplicated.map((f) => FIELD_LABELS[f as keyof typeof FIELD_LABELS] ?? f).join(", ")}
              </span>
            )}
            {error && (
              <span className="text-[12px]" style={{ color: "var(--red)" }}>
                {error}
              </span>
            )}
            <span className="dim ml-auto text-[12px]">
              결과:{" "}
              {result
                ? `신규 ${result.inserted.toLocaleString()} / 갱신 ${result.updated.toLocaleString()} / 실패 ${result.failed.toLocaleString()}`
                : "—"}
            </span>
            {result && (
              <button className="btn btn-export" onClick={onClose}>
                완료 — 닫기
              </button>
            )}
          </div>
          {result && result.failed > 0 && (
            <div className="tbl-wrap mt-2" style={{ maxHeight: 120 }}>
              <table className="tbl w-full">
                <thead>
                  <tr>
                    <th style={{ width: 70 }}>행</th>
                    <th>실패 사유</th>
                  </tr>
                </thead>
                <tbody>
                  {result.failDetail.map((f, i) => (
                    <tr key={i}>
                      <td className="num">{f.row}</td>
                      <td>{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
