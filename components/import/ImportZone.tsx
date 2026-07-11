/**
 * components/import/ImportZone.tsx
 * 역할: 점선 드롭존 — 항상 데이터 테이블 바로 위 배치(절대 원칙 4). 클릭/드래그 → 파일 선택 → onFile 콜백
 * 연결: 화면1·화면2 → MappingModal(화면3) 오픈 트리거
 * ✅할것: import 전에도 영역·파일명 자리 항상 표시(화면 예측성 — "파일을 선택하세요")
 * ⛔말것: 여기서 파싱·업로드 금지(MappingModal 담당)
 * 최근변경: 2026-07-11 최초 작성
 */
"use client";

import { useRef, useState, type DragEvent } from "react";

export default function ImportZone({ onFile }: { onFile: (f: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [lastFile, setLastFile] = useState<string | null>(null);

  function handle(f: File | undefined | null) {
    if (!f) return;
    setLastFile(f.name);
    onFile(f);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    handle(e.dataTransfer.files?.[0]);
  }

  return (
    <div
      className={`dropzone mb-2 flex items-center gap-3 ${dragOver ? "drag-over" : ""}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      role="button"
      aria-label="엑셀 파일 Import"
    >
      <span className="text-[16px]">⬆</span>
      <span className="text-[12.5px] font-semibold">
        엑셀(.xlsx)을 드래그하거나 클릭하여 Import
      </span>
      <span className="dim ml-auto text-[12px]">
        선택 파일: {lastFile ?? "파일을 선택하세요"}
      </span>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          handle(e.target.files?.[0]);
          e.target.value = ""; // 같은 파일 재선택 허용
        }}
      />
    </div>
  );
}
