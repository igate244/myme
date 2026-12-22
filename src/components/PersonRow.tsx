// src/components/PersonRow.tsx — 年表・これからの上に並ぶ家族の丸いアイコン（目線の切り替え）
import React from "react";
import type { FamilyPerson } from "./kiroku/useFamily";
import { ACCENT, TEXT_MAIN, TEXT_MUTED } from "./uiStyles";

export const ALL = "__all";

const initial = (name: string): string => (name === "自分" ? "自" : (Array.from(name)[0] ?? "?"));

const PersonRow: React.FC<{
  people: FamilyPerson[];
  value: string;
  onChange: (id: string) => void;
  /** 右端に置くもの（「家族と毎年の日」など） */
  trailing?: React.ReactNode;
  /** 小さい文字の並び（VISION で使う。2026-12-22 本人の指定「上のフィルターでかい・カラフルすぎ」） */
  compact?: boolean;
}> = ({ people, value, onChange, trailing, compact }) =>
  compact ? (
    <div style={{ display: "flex", gap: 6, overflowX: "auto", width: "100%", scrollbarWidth: "none" }}>
      {[{ id: ALL, name: "みんな" }, ...people].map((p) => {
        const on = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(p.id)}
            style={{
              flexShrink: 0,
              padding: "4px 12px",
              borderRadius: 999,
              border: `1px solid ${on ? ACCENT : "#3b362d"}`,
              background: on ? `${ACCENT}22` : "transparent",
              color: on ? ACCENT : TEXT_MUTED,
              fontSize: "0.78rem",
              fontWeight: on ? 700 : 500,
              whiteSpace: "nowrap",
            }}
          >
            {p.name}
          </button>
        );
      })}
      {trailing}
    </div>
  ) : (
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
                background: on ? p.color : `${p.color}22`,
                color: on ? "#1a160f" : p.color,
                border: `2px solid ${on ? p.color : `${p.color}88`}`,
              }}
            >
              {p.id === ALL ? "全員" : initial(p.name)}
            </span>
            <span style={{ fontSize: "0.7rem", color: on ? TEXT_MAIN : p.id === ALL ? TEXT_MUTED : `${p.color}cc`, fontWeight: on ? 700 : 500, whiteSpace: "nowrap" }}>{p.name}</span>
          </button>
        );
      })}
      {trailing}
    </div>
  );

export default PersonRow;
