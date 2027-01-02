// src/components/growth/ViewSwitch.tsx — 子どもの成長の見せ方：タイムライン｜写真｜くらべる（MYME と sukulog で同じ）
import React from "react";
import { SURFACE_2, TEXT_MUTED, soft } from "../uiStyles";

export type GrowthView = "line" | "photos" | "compare";
const ITEMS: Array<[GrowthView, string]> = [["line", "タイムライン"], ["photos", "写真"], ["compare", "くらべる"]];

const ViewSwitch: React.FC<{ value: GrowthView; /** くらべられる学年がある（2人以上が通った） */ compare: boolean; onChange: (v: GrowthView) => void }> = ({ value, compare, onChange }) => (
  <div role="group" aria-label="見せ方" style={{ display: "flex", background: SURFACE_2, borderRadius: 999, padding: 4, marginBottom: 14 }}>
    {ITEMS.filter(([id]) => id !== "compare" || compare).map(([id, label]) => (
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} style={{ flex: compare ? "1 1 auto" : 1, border: "none", borderRadius: 999, minHeight: "2.5rem", padding: "1px 6px", whiteSpace: "nowrap", fontSize: "min(0.92rem, 4.1vw)", fontWeight: 600, ...(value === id ? soft : { background: "transparent", color: TEXT_MUTED }) }}>
        {label}
      </button>
    ))}
  </div>
);

export default ViewSwitch;
