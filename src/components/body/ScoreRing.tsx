// src/components/body/ScoreRing.tsx — 点の内訳の輪と、その並び（睡眠の点・コンディションで同じ）
//
// 区切りの長さ＝配点、色＝取れた点、暗い所＝減った分、点線＝計算に入れない項目。
import React from "react";
import { ringParts } from "../../domain/scoreRing";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, LIT_TEXT } from "../uiStyles";

/** 項目の色と印。色が見分けにくくても読めるように、輪と右の並びに同じ1文字を入れる */
export type RingLook<K extends string> = Record<K, { color: string; mark: string }>;
type RingItem<K extends string> = { key: K; label: string; max: number; got: number | null };

const SIZE = 148;
const R = 62;
const W = 18;
const at = (deg: number): [number, number] => [SIZE / 2 + R * Math.sin((deg * Math.PI) / 180), SIZE / 2 - R * Math.cos((deg * Math.PI) / 180)];
const arc = (from: number, to: number): string => {
  const [x, y] = at(from);
  const [u, v] = at(to);
  return `M${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`;
};

/** 印を置く角度（区切りの始めから） */
const MARK_AT = 10;

/** mini＝ホームの輪の大きさ。印は小さすぎて読めないので出さず、まん中の数字だけにする */
export const Ring = <K extends string>({ total, items, look, mini }: { total: number | null; items: RingItem<K>[]; look: RingLook<K>; mini?: number | string }): React.ReactElement => (
  <svg
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    role="img"
    aria-label={`${total === null ? "合計の点は出していない" : `${total}点`}。${items.map((i) => (i.got === null ? `${i.label}は計算に入れない` : `${i.label} ${i.max}点のうち${i.got}点`)).join("、")}`}
    style={mini ? { display: "block", width: mini, height: mini, flexShrink: 0 } : { display: "block", width: "42%", minWidth: 124, maxWidth: SIZE, flexShrink: 0 }}
  >
    {ringParts(items).map((p) => {
      const { color, mark } = look[p.key];
      const [x, y] = at(p.from + MARK_AT);
      const onColor = p.filled !== null && p.filled >= p.from + MARK_AT;
      return (
        <g key={p.key} fill="none">
          {p.filled === null ? (
            // 測れていない所：減った分（暗い太い帯）と見分けがつくように、細い点線にする
            <path d={arc(p.from + (mini ? 0 : MARK_AT * 2), p.to)} stroke={TEXT_MUTED} strokeWidth={mini ? 3 : 1.5} strokeDasharray={mini ? "3 7" : "2 4"} />
          ) : (
            <>
              <path d={arc(p.from, p.to)} stroke={LINE_2} strokeWidth={mini ? 13 : W} />
              {p.filled > p.from && <path d={arc(p.from, p.filled)} stroke={color} strokeWidth={mini ? 13 : W} />}
            </>
          )}
          {!mini && (
            <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={11} fontWeight={700} fill={onColor ? LIT_TEXT : TEXT_SUB}>
              {mark}
            </text>
          )}
        </g>
      );
    })}
    <text x={SIZE / 2} y={SIZE / 2 + (mini ? 17 : 9)} textAnchor="middle" fontSize={mini ? 50 : total === null ? 24 : 42} fontWeight={400} letterSpacing="-0.02em" fill={total === null ? TEXT_MUTED : TEXT_MAIN}>
      {total ?? (mini ? "–" : "—")}
    </text>
    {!mini && (
      <text x={SIZE / 2} y={SIZE / 2 + 26} textAnchor="middle" fontSize={11} fill={TEXT_MUTED}>
        {total === null ? "点なし" : "点"}
      </text>
    )}
  </svg>
);

/** 輪の右の並び：印・名前・点と、その下のひとこと */
export const RingRows = <K extends string>({ items, look }: { items: (RingItem<K> & { note?: React.ReactNode })[]; look: RingLook<K> }): React.ReactElement => (
  <div style={{ flex: "1 1 9.4rem", minWidth: 0, display: "grid", gap: 10 }}>
    {items.map((i) => {
      const { color, mark } = look[i.key];
      const off = i.got === null;
      return (
        <div key={i.key} style={{ display: "grid", gridTemplateColumns: "17px minmax(0, 1fr) auto", columnGap: 7, alignItems: "baseline" }}>
          <span aria-hidden style={{ width: 17, height: 17, boxSizing: "border-box", borderRadius: 4, display: "grid", placeItems: "center", fontSize: 11, lineHeight: 1, fontWeight: 700, color: off ? TEXT_SUB : LIT_TEXT, background: off ? "none" : color, border: off ? `1px dashed ${TEXT_MUTED}` : "none" }}>{mark}</span>
          <span style={{ fontSize: "0.82rem", color: off ? TEXT_SUB : TEXT_MAIN }}>{i.label}</span>
          <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
            <strong style={{ fontSize: "1.06rem", fontWeight: 500, color: off ? TEXT_MUTED : TEXT_MAIN }}>{off ? "—" : i.got}</strong>
            <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}> / {i.max}</span>
          </span>
          <span style={{ gridColumn: "2 / -1", marginTop: 1, fontSize: "0.72rem", lineHeight: 1.45, color: TEXT_MUTED }}>{i.note}</span>
        </div>
      );
    })}
  </div>
);

/** 輪と並びを横に（せまければ縦に） */
export const ringBox: React.CSSProperties = { marginTop: 12, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "14px 14px" };
