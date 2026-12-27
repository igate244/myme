// src/components/body/SleepScoreCard.tsx — 睡眠の点の内訳（輪。欠けた所を見れば、どこで何点減ったかが分かる）
import React, { useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { ringParts } from "../../domain/scoreRing";
import { DEFAULT_SLEEP_GOAL, coverNote, isClock, type SleepItemKey, type SleepScore } from "../../domain/sleepScore";
import { sleepGoalQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { cardStyle, errorTextStyle, LINE, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { BeforeBed } from "./PhoneCard";

/** 項目の色と印。色が見分けにくくても読めるように、輪と右の並びに同じ1文字を入れる */
const LOOK: Record<SleepItemKey, { color: string; mark: string }> = {
  time: { color: "#d9a088", mark: "時" },
  bed: { color: "#e6c79c", mark: "寝" },
  wake: { color: "#7fbf9a", mark: "途" },
  heart: { color: "#d9776c", mark: "心" },
};
const INK = "#1a160f";

const SIZE = 148;
const R = 62;
const W = 20;
const at = (deg: number): [number, number] => [SIZE / 2 + R * Math.sin((deg * Math.PI) / 180), SIZE / 2 - R * Math.cos((deg * Math.PI) / 180)];
const arc = (from: number, to: number): string => {
  const [x, y] = at(from);
  const [u, v] = at(to);
  return `M${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`;
};

/** 印を置く角度（区切りの始めから） */
const MARK_AT = 10;

const Ring: React.FC<{ score: SleepScore }> = ({ score }) => (
  <svg
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    role="img"
    aria-label={`${score.total === null ? "合計の点は出していない" : `${score.total}点`}。${score.items.map((i) => (i.got === null ? `${i.label}は計算に入れない` : `${i.label} ${i.max}点のうち${i.got}点`)).join("、")}`}
    style={{ display: "block", width: "42%", minWidth: 124, maxWidth: SIZE, flexShrink: 0 }}
  >
    {ringParts(score.items).map((p) => {
      const { color, mark } = LOOK[p.key];
      const [x, y] = at(p.from + MARK_AT);
      const onColor = p.filled !== null && p.filled >= p.from + MARK_AT;
      return (
        <g key={p.key} fill="none">
          {p.filled === null ? (
            // 測れていない所：減った分（暗い太い帯）と見分けがつくように、細い点線にする
            <path d={arc(p.from + MARK_AT * 2, p.to)} stroke={TEXT_MUTED} strokeWidth={1.5} strokeDasharray="2 4" />
          ) : (
            <>
              <path d={arc(p.from, p.to)} stroke={LINE_2} strokeWidth={W} />
              {p.filled > p.from && <path d={arc(p.from, p.filled)} stroke={color} strokeWidth={W} />}
            </>
          )}
          <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={11} fontWeight={700} fill={onColor ? INK : TEXT_SUB}>
            {mark}
          </text>
        </g>
      );
    })}
    <text x={SIZE / 2} y={SIZE / 2 + 9} textAnchor="middle" fontSize={score.total === null ? 24 : 38} fontWeight={700} fill={score.total === null ? TEXT_MUTED : TEXT_MAIN}>
      {score.total ?? "—"}
    </text>
    <text x={SIZE / 2} y={SIZE / 2 + 26} textAnchor="middle" fontSize={11} fill={TEXT_MUTED}>
      {score.total === null ? "点なし" : "点"}
    </text>
  </svg>
);

/** 寝る時刻の目標。押すとスマホの時刻選びが開き、選ぶとすぐ点に入る（前の日の点も新しい目標で計算し直す） */
const BedGoal: React.FC = () => {
  const store = useLifeStore();
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <label style={{ marginTop: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "5px 6px 5px 12px", borderRadius: 10, background: SURFACE_2, fontSize: "0.8rem", color: TEXT_SUB }}>
        寝る時刻の目標
        <input
          type="time"
          data-kept
          aria-label="寝る時刻の目標"
          value={goal.bed}
          onChange={(e) => {
            const bed = e.target.value;
            if (!isClock(bed)) return; // 消す・打ちかけは入れない
            setFailed(false);
            store.changeSleepGoal((cur) => ({ ...cur, bed })).catch((err: unknown) => {
              console.error(err);
              setFailed(true);
            });
          }}
          style={{ colorScheme: "dark", minHeight: 34, boxSizing: "border-box", padding: "4px 6px", border: "none", background: "transparent", color: TEXT_MAIN, fontSize: "0.92rem", fontFamily: "inherit" }}
        />
      </label>
      {failed && <div style={{ ...errorTextStyle, margin: "6px 0 0" }}>目標を保存できなかった。もう一度選んでみて</div>}
    </>
  );
};

/** 内訳。bedPhone は寝る前1時間のスマホ（分。無ければ出さない）。score が無いのは昼寝だけの日 */
export const ScoreCard: React.FC<{ score?: SleepScore; bedPhone?: number | null }> = ({ score, bedPhone = null }) => {
  const note = score ? coverNote(score) : null;
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>点の内訳</div>
      {!score && <div style={{ marginTop: 8, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>昼寝だけの日は、点を出していない</div>}
      {score && (
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: "14px 14px" }}>
          <Ring score={score} />
          <div style={{ flex: "1 1 9.4rem", minWidth: 0, display: "grid", gap: 10 }}>
            {score.items.map((i) => {
              const { color, mark } = LOOK[i.key];
              const off = i.got === null;
              const words = i.key === "bed" && !off ? `目標${i.note}` : i.note;
              return (
                <div key={i.key} style={{ display: "grid", gridTemplateColumns: "17px minmax(0, 1fr) auto", columnGap: 7, alignItems: "baseline" }}>
                  <span aria-hidden style={{ width: 17, height: 17, boxSizing: "border-box", borderRadius: 4, display: "grid", placeItems: "center", fontSize: 11, lineHeight: 1, fontWeight: 700, color: off ? TEXT_SUB : INK, background: off ? "none" : color, border: off ? `1px dashed ${TEXT_MUTED}` : "none" }}>{mark}</span>
                  <span style={{ fontSize: "0.82rem", color: off ? TEXT_SUB : TEXT_MAIN }}>{i.label}</span>
                  <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    <strong style={{ fontSize: "1.02rem", color: off ? TEXT_MUTED : TEXT_MAIN }}>{off ? "—" : i.got}</strong>
                    <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}> / {i.max}</span>
                  </span>
                  <span style={{ gridColumn: "2 / -1", marginTop: 1, fontSize: "0.72rem", lineHeight: 1.45, color: TEXT_MUTED }}>
                    {i.value !== "—" && <span style={{ color: TEXT_SUB, marginRight: words ? 7 : 0 }}>{i.value}</span>}
                    {words && <span style={{ display: "inline-block" }}>{words}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {note && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: "0.74rem", lineHeight: 1.6, color: TEXT_SUB }}>
          {note.text}
          {note.sum && <div style={{ marginTop: 2, fontSize: "0.92rem", color: TEXT_MAIN }}>{note.sum}</div>}
        </div>
      )}
      {score && <BedGoal />}
      <BeforeBed min={bedPhone} />
    </div>
  );
};
