// src/components/home/SideRings.tsx — ホームのコンディションの輪の横に並べる、睡眠とスマホの小さい輪
//
// 前は数字と14日分の折れ線だった（2026-12-27 本人「その横は格好悪いな」→ 絵2つから「小さい輪で公開」）。日ごとの動きは、からだの「推移」で見る。
import React from "react";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

export type SideItem = {
  key: "sleep" | "phone";
  name: string;
  color: string;
  /** その日の分。届いていなければ null */
  min: number | null;
  /** 14日の平均 */
  average: number | null;
  /** まだ途中の日 */
  open: boolean;
  onOpen: () => void;
};
const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;
const press: React.CSSProperties = { padding: 0, background: "transparent", border: "none", color: TEXT_MAIN, minWidth: 0 };
const spoken = (x: SideItem): string => `${x.name}：${x.min === null ? "まだ届いていない" : hm(x.min)}${x.average === null ? "" : `、平均 ${hm(x.average)}`}`;

/** 左のコンディションの輪の大きさ。小さい輪も、この高さのまん中にそろえる */
export const BIG_RING = "min(84px, 23vw)";
const R = 43;
const LAP = 2 * Math.PI * R;
/** 1周＝平均。多い少ないは、色や言葉で決めつけない。平均をこえた分は、白っぽい線で上に重ねる */
export const SideRings: React.FC<{ items: SideItem[] }> = ({ items }) => (
  <>
    {items.map((x) => {
      const share = x.min === null || !x.average ? 0 : Math.min(2, x.min / x.average);
      const over = share > 1;
      const arc = (part: number, color = x.color): React.ReactNode => <circle cx="50" cy="50" r={R} stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${part * LAP} ${LAP}`} transform="rotate(-90 50 50)" />;
      return (
        <button key={x.key} type="button" disabled={x.min === null} aria-label={spoken(x)} onClick={x.onOpen} style={{ ...press, flex: "1 1 0", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span style={{ height: BIG_RING, display: "grid", placeItems: "center" }}>
            <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" style={{ display: "block", width: "min(62px, 17vw)" }}>
              <circle cx="50" cy="50" r={R} stroke={x.min === null ? TEXT_MUTED : LINE_2} strokeWidth={x.min === null ? 2 : 7} strokeDasharray={x.min === null ? "3 7" : undefined} />
              {share > 0 && arc(Math.min(1, share))}
              {over && arc(share - 1, "#fff8ec")}
              <text x="50" y="59" textAnchor="middle" fontSize="26" fill={x.min === null ? TEXT_MUTED : TEXT_MAIN} letterSpacing="-0.4">{x.min === null ? "–" : hm(x.min)}</text>
            </svg>
          </span>
          <span style={{ marginTop: 6, fontSize: "min(0.74rem, 3.4vw)", lineHeight: 1.2, color: TEXT_SUB, whiteSpace: "nowrap" }}>{x.name}</span>
          <span style={{ marginTop: 3, fontSize: "min(0.64rem, 3vw)", lineHeight: 1.2, color: TEXT_MUTED, whiteSpace: "nowrap" }}>{x.min === null ? "まだ" : x.open ? "今のところ" : x.average === null ? " " : `平均 ${hm(x.average)}`}</span>
        </button>
      );
    })}
  </>
);
