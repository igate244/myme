// src/components/home/SideRings.tsx — ホームのコンディションの輪の横に並べる、睡眠とスマホの小さい輪
//
// 前は数字と14日分の折れ線だった（2026-12-27 本人「その横は格好悪いな」→ 絵2つから「小さい輪で公開」）。日ごとの動きは、からだの「推移」で見る。
// 1周＝1日の目標（domain/dayGoals.ts、2026-12-27 本人「睡眠もスマホも目標を入れよう」「それで円グラフは作ろう」。前は14日の平均）。
// 睡眠は届いたら輪がつながって、名前の横に ✓ が付く。長く寝た分は足さない。スマホは「むだ」に分けたアプリの時間だけで（domain/appKind.ts）、超えた分だけ別の色を上に重ねる。
// 名前は輪の右。目標の数字は出さない（v3.12、2026-12-28 本人「上下方向に狭く」→ 絵2つから「案2で目標は消していい」）。目標は、からだの「今日」で見て変える。
import React from "react";
import { goalRing } from "../../domain/dayGoals";
import { CONDITION_LOOK } from "../body/ConditionCard";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

export type SideItem = {
  key: "sleep" | "phone";
  name: string;
  /** その日の分。届いていなければ null */
  min: number | null;
  /** 1日の目標（分） */
  goal: number;
  /** まだ途中の日 */
  open: boolean;
  onOpen: () => void;
};
const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;
const press: React.CSSProperties = { padding: 0, background: "transparent", border: "none", color: TEXT_MAIN, minWidth: 0 };
const spoken = (x: SideItem): string => `${x.name}：${x.min === null ? "まだ届いていない" : hm(x.min)}${x.open ? "（今のところ）" : ""}、目標 ${hm(x.goal)}${x.min === null || x.min === x.goal ? "" : x.key === "sleep" ? (x.min > x.goal ? "に届いた" : "") : x.min > x.goal ? `より${hm(x.min - x.goal)}長い` : ""}`;

/** 左のコンディションの輪の大きさ。小さい輪も、この高さのまん中にそろえる */
export const BIG_RING = "min(70px, 19vw)";
const R = 43;
const LAP = 2 * Math.PI * R;
/** 目標を超えたスマホの分の色 */
const OVER = "#dc8f72";
export const SideRings: React.FC<{ items: SideItem[] }> = ({ items }) => (
  <>
    {items.map((x) => {
      const ring = goalRing(x.key, x.min, x.goal);
      const arc = (part: number, color: string): React.ReactNode => <circle cx="50" cy="50" r={R} stroke={color} strokeWidth="7" strokeLinecap={part >= 1 ? "butt" : "round"} strokeDasharray={`${part * LAP} ${LAP}`} transform="rotate(-90 50 50)" />;
      return (
        <button key={x.key} type="button" disabled={x.min === null} aria-label={spoken(x)} onClick={x.onOpen} style={{ ...press, display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ height: BIG_RING, display: "grid", placeItems: "center" }}>
            <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" style={{ display: "block", width: "min(52px, 13.6vw)" }}>
              <circle cx="50" cy="50" r={R} stroke={x.min === null ? TEXT_MUTED : LINE_2} strokeWidth={x.min === null ? 2 : 7} strokeDasharray={x.min === null ? "3 7" : undefined} />
              {ring.fill > 0 && arc(ring.fill, CONDITION_LOOK[x.key].color)}
              {ring.over > 0 && arc(ring.over, OVER)}
              <text x="50" y="59" textAnchor="middle" fontSize="26" fill={x.min === null ? TEXT_MUTED : TEXT_MAIN} letterSpacing="-0.4">{x.min === null ? "–" : hm(x.min)}</text>
            </svg>
          </span>
          <span style={{ whiteSpace: "nowrap", lineHeight: 1.3, textAlign: "left" }}>
            <span style={{ display: "block", fontSize: "min(0.74rem, 3.4vw)", color: TEXT_SUB }}>
              {x.name}{ring.reached && <span style={{ color: CONDITION_LOOK.sleep.color }}> ✓</span>}
            </span>
            {(x.min === null || x.open) && <span style={{ display: "block", fontSize: "min(0.64rem, 3vw)", color: TEXT_MUTED }}>{x.min === null ? "まだ" : "途中"}</span>}
          </span>
        </button>
      );
    })}
  </>
);
