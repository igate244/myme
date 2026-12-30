// src/components/growth/Kids.tsx — だれの記録かの出し方：色の点と、大きく見る時の名前の行（2人以上の記録も同じ部品で。2026-12-30）
import React from "react";
import { ageText, type GrowthChild } from "./growthParts";

/** 子どもの色の点。2人以上なら、少し重ねて並べる（一覧で場所を取らないように） */
export const Dots: React.FC<{ kids: GrowthChild[]; size?: number; /** 点のまわりの縁（重なりと、写真の上でも見分けるため） */ ring?: string; style?: React.CSSProperties }> = ({ kids, size = 9, ring = "#1b1917", style }) => (
  <span aria-hidden="true" style={{ display: "inline-flex", flexShrink: 0, ...style }}>
    {kids.map((c, i) => (
      <span key={c.id} style={{ width: size, height: size, borderRadius: 999, background: c.color, flexShrink: 0, ...(i > 0 ? { marginLeft: -2 } : null), ...(kids.length > 1 ? { boxShadow: `0 0 0 1.5px ${ring}` } : null) }} />
    ))}
  </span>
);

/** 「● 花子 8歳4ヶ月  ● 太郎 4歳6ヶ月」。入りきらなければ、子どもごとに折り返す */
export const KidLine: React.FC<{ kids: GrowthChild[]; w: { date?: string }; nendo: number | null; style?: React.CSSProperties }> = ({ kids, w, nendo, style }) => (
  <p style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 18px", margin: 0, ...style }}>
    {kids.map((c) => (
      <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0 }}>
        <Dots kids={[c]} />
        <span style={{ fontWeight: 600, minWidth: 0 }}>{c.name}</span>
        <span>{ageText(c, w, nendo)}</span>
      </span>
    ))}
  </p>
);
