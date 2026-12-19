// src/components/PersonRow.tsx — 年表・これからの上に並ぶ家族の丸いアイコン（目線の切り替え）
import React from "react";
import type { FamilyPerson } from "./kiroku/useFamily";
import { ACCENT, LINE_2, TEXT_MAIN, TEXT_MUTED, SURFACE_2 } from "./uiStyles";

export const ALL = "__all";

const initial = (name: string): string => (name === "自分" ? "自" : Array.from(name)[0] ?? "?");

const PersonRow: React.FC<{
  people: FamilyPerson[];
  value: string;
  onChange: (id: string) => void;
  /** 右端に置くもの（「家族と毎年の日」など） */
  trailing?: React.ReactNode;
}> = ({ people, value, onChange, trailing }) => (
  <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 2, width: "100%" }}>
    {[{ id: ALL, name: "みんな", color: ACCENT }, ...people].map((p) => {
      const on = value === p.id;
      return (
        <button
          key={p.id}
          type="button"
          onClick={() => onChange(p.id)}
          style={{ background: "transparent", border: "none", padding: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, flexShrink: 0, minWidth: 48 }}
        >
          <span
            style={{
              width: 46,
              height: 46,
              borderRadius: 999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: p.id === ALL ? "0.78rem" : "1rem",
              background: on ? p.color : SURFACE_2,
              color: on ? "#1a160f" : p.color,
              border: `2px solid ${on ? p.color : LINE_2}`,
            }}
          >
            {p.id === ALL ? "全員" : initial(p.name)}
          </span>
          <span style={{ fontSize: "0.7rem", color: on ? TEXT_MAIN : TEXT_MUTED, fontWeight: on ? 700 : 500, whiteSpace: "nowrap" }}>{p.name}</span>
        </button>
      );
    })}
    {trailing}
  </div>
);

export default PersonRow;
