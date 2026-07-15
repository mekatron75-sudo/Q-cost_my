/**
 * components/common/PlantPicker.tsx
 * 역할: 활성 공장 선택 드롭다운(상단바) — 다공장 테넌트 대비. 선택값을 쿠키에 저장(후속 API가 읽음)
 * 연결: app/(main)/layout.tsx(session.plantId·plants 주입) / lib/session.ts(기본 plantId)
 * ✅할것: plants를 props로만 렌더(하드코딩 금지), 선택 시 qcost-plant 쿠키 기록
 * ⛔말것: 여기서 DB 조회 금지(서버 레이아웃이 주입), localStorage 금지
 * 최근변경: 2026-07-15 Phase 3 최초 작성(골격 — 화면 데이터 연동은 후속 Phase)
 */
"use client";

import { useState } from "react";

export const PLANT_COOKIE = "qcost-plant";

interface PlantOption {
  id: string;
  name: string;
}

export default function PlantPicker({
  plants,
  activeId,
  orgName,
}: {
  plants: PlantOption[];
  activeId: string | null;
  orgName: string;
}) {
  const [current, setCurrent] = useState(activeId ?? plants[0]?.id ?? "");

  function change(id: string) {
    setCurrent(id);
    document.cookie = `${PLANT_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  }

  if (plants.length === 0) {
    return (
      <select className="pick" disabled title="공장 없음(시드 필요)">
        <option>{orgName} · 공장 없음</option>
      </select>
    );
  }

  return (
    <select
      className="pick"
      value={current}
      onChange={(e) => change(e.target.value)}
      title="공장 선택"
      aria-label="공장 선택"
    >
      {plants.map((p) => (
        <option key={p.id} value={p.id}>
          {orgName} · {p.name}
        </option>
      ))}
    </select>
  );
}
