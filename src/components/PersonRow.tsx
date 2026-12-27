// src/components/PersonRow.tsx — 年表・VISION の上に並ぶ家族の丸（目線の切り替え）
// 丸の中に名前を2文字まで入れる（下のラベルはなし。2026-12-22 本人の指定「自と自分が二重なのがイマイチ」）。
// calm（VISION）は人ごとの色を使わない落ち着いた色。
import React from "react";
import type { FamilyPerson } from "./kiroku/useFamily";
import { ACCENT, TEXT_SUB, LINE_2, SOFT_TEXT } from "./uiStyles";

export const ALL = "__all";

const short = (name: string): string => Array.from(name.trim()).slice(0, 2).join("") || "?";

const PersonRow: React.FC<{
  people: FamilyPerson[];
  value: string;
  onChange: (id: string) => void;
  /** 右端に置くもの（「家族と毎年の日」など） */
  trailing?: React.ReactNode;
  /** 人ごとの色を使わない（VISION） */
  calm?: boolean;
}> = ({ people, value, onChange, trailing, calm }) => (
  <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2, width: "100%", alignItems: "center", scrollbarWidth: "none" }}>
    {[{ id: ALL, name: "全員", color: ACCENT }, ...people].map((p) => {
      const on = value === p.id;
      const color = calm ? ACCENT : p.color;
      const label = p.id === ALL ? "全員" : short(p.name);
      return (
        <button
          key={p.id}
          type="button"
          aria-label={p.id === ALL ? "みんな" : p.name}
          aria-pressed={on}
          onClick={() => onChange(p.id)}
          style={{
            flexShrink: 0,
            width: 40,
            height: 40,
            borderRadius: 999,
            padding: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 600,
            fontSize: label.length >= 2 ? "0.74rem" : "0.9rem",
            letterSpacing: "-0.02em",
            background: on ? `${color}38` : calm ? "transparent" : `${color}12`,
            color: on ? (calm || p.id === ALL ? SOFT_TEXT : color) : calm ? TEXT_SUB : color,
            border: `1px solid ${on ? `${color}88` : calm ? LINE_2 : `${color}2e`}`,
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </button>
      );
    })}
    {trailing}
  </div>
);

export default PersonRow;
