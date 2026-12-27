// src/components/body/SleepScoreCard.tsx — 睡眠の点（大きい数字の横）と、その内訳（どこで何点減ったか）
import React, { useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { DEFAULT_SLEEP_GOAL, coverNote, isClock, type SleepScore } from "../../domain/sleepScore";
import { sleepGoalQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { cardStyle, errorTextStyle, LINE, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY } from "./charts";
import { BeforeBed } from "./PhoneCard";

/** 睡眠時間の横に小さく出す点。出せない日は何も出さない */
export const ScoreAside: React.FC<{ score?: SleepScore }> = ({ score }) =>
  score?.total == null ? null : (
    <span style={{ float: "right", fontSize: "1.25rem", color: ACCENT_BODY, whiteSpace: "nowrap" }}>
      {score.total}
      <span style={{ fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 3 }}>点</span>
    </span>
  );

/** 寝る時刻の目標。押すとスマホの時刻選びが開き、選ぶとすぐ点に入る（前の日の点も新しい目標で計算し直す） */
const BedGoal: React.FC<{ note: string }> = ({ note }) => {
  const store = useLifeStore();
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [failed, setFailed] = useState(false);
  return (
    <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 7, fontSize: "0.72rem", color: TEXT_MUTED }}>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 7, flexShrink: 0, whiteSpace: "nowrap" }}>
        目標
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
          style={{ colorScheme: "dark", minHeight: 34, boxSizing: "border-box", padding: "4px 8px", borderRadius: 8, border: `1px solid ${LINE_2}`, background: SURFACE_2, color: TEXT_MAIN, fontSize: "0.86rem", fontFamily: "inherit" }}
        />
      </label>
      <span>{note}</span>
      {failed && <span style={{ ...errorTextStyle, margin: 0 }}>目標を保存できなかった。もう一度選んでみて</span>}
    </div>
  );
};

/** 内訳。睡眠の記録が無い日は出さない。bedPhone は寝る前1時間のスマホ（分。無ければ出さない） */
export const ScoreCard: React.FC<{ score?: SleepScore; bedPhone?: number | null }> = ({ score, bedPhone = null }) => {
  if (!score) return null;
  const note = coverNote(score);
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>点の内訳</div>
      {score.items.map((i) => (
        <div key={i.key} style={{ marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: "0.84rem", color: TEXT_MAIN }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              {i.label}
              <span style={{ color: TEXT_SUB, marginLeft: 8 }}>{i.value === "—" ? "" : i.value}</span>
            </span>
            <span style={{ whiteSpace: "nowrap", color: i.got === null ? TEXT_MUTED : TEXT_MAIN }}>
              {i.got === null ? (
                <span style={{ fontSize: "0.74rem" }}>計算に入れない</span>
              ) : (
                <>
                  {i.got}
                  <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}> / {i.max}</span>
                </>
              )}
            </span>
          </div>
          <div style={{ height: 3, borderRadius: 2, background: LINE, marginTop: 6, overflow: "hidden" }}>
            {i.got !== null && <div style={{ height: 3, width: `${(i.got / i.max) * 100}%`, background: ACCENT_BODY, opacity: 0.6 }} />}
          </div>
          {i.key === "bed" && i.got !== null ? <BedGoal note={i.note} /> : i.note && <div style={{ marginTop: 4, fontSize: "0.72rem", lineHeight: 1.5, color: TEXT_MUTED }}>{i.note}</div>}
        </div>
      ))}
      {note && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: "0.74rem", lineHeight: 1.6, color: TEXT_SUB }}>
          {note.text}
          {note.sum && <div style={{ marginTop: 2, fontSize: "0.92rem", color: TEXT_MAIN }}>{note.sum}</div>}
        </div>
      )}
      <BeforeBed min={bedPhone} />
    </div>
  );
};
