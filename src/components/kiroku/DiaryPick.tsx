// src/components/kiroku/DiaryPick.tsx — 日記の写真を横に並べて、押して選ぶ（日記のあとのおすすめで使う）
import React from "react";
import DiaryPhoto from "../hibi/DiaryPhoto";
import { ACCENT } from "../uiStyles";

const DiaryPick: React.FC<{ photos: string[]; on: (ref: string) => boolean; onTap: (ref: string) => void; size?: number }> = ({ photos, on, onTap, size = 60 }) => (
  <div data-side-scroll style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", padding: 3, margin: -3 }}>
    {photos.map((r) => (
      <span key={r} data-on={on(r)} style={{ position: "relative", flexShrink: 0, borderRadius: 12, padding: 2, boxShadow: `0 0 0 2px ${on(r) ? ACCENT : "transparent"}` }}>
        <DiaryPhoto fileId={r} size={size} onTap={() => onTap(r)} />
        {on(r) && <span aria-label="付けた" style={{ position: "absolute", right: 6, bottom: 6, width: 20, height: 20, borderRadius: 999, background: ACCENT, color: "#1a1613", fontSize: "0.7rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>✓</span>}
      </span>
    ))}
  </div>
);

export default DiaryPick;
