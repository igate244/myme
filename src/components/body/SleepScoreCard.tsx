// src/components/body/SleepScoreCard.tsx — 睡眠の点の内訳（輪。欠けた所を見れば、どこで何点減ったかが分かる）
import React, { useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { DEFAULT_SLEEP_GOAL, coverNote, isClock, type SleepItemKey, type SleepScore } from "../../domain/sleepScore";
import { sleepGoalQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { cardStyle, errorTextStyle, LINE, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import GoalStep from "./GoalStep";
import { BeforeBed } from "./PhoneCard";
import { Ring, RingRows, ringBox, type RingLook } from "./ScoreRing";

const LOOK: RingLook<SleepItemKey> = {
  time: { color: "#d9a088", mark: "時" },
  bed: { color: "#e6c79c", mark: "寝" },
  wake: { color: "#7fbf9a", mark: "途" },
  heart: { color: "#d9776c", mark: "心" },
};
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
        <div style={ringBox}>
          <Ring total={score.total} items={score.items} look={LOOK} />
          <RingRows
            look={LOOK}
            items={score.items.map((i) => {
              const words = i.key === "bed" && i.got !== null ? `目標${i.note}` : i.note;
              return {
                ...i,
                note: (
                  <>
                    {i.value !== "—" && <span style={{ color: TEXT_SUB, marginRight: words ? 7 : 0 }}>{i.value}</span>}
                    {words && <span style={{ display: "inline-block" }}>{words}</span>}
                  </>
                ),
              };
            })}
          />
        </div>
      )}
      {note && (
        <div style={{ marginTop: 14, paddingTop: 10, borderTop: `1px solid ${LINE}`, fontSize: "0.74rem", lineHeight: 1.6, color: TEXT_SUB }}>
          {note.text}
          {note.sum && <div style={{ marginTop: 2, fontSize: "0.92rem", color: TEXT_MAIN }}>{note.sum}</div>}
        </div>
      )}
      {score && <BedGoal />}
      {score && <GoalStep goal="sleepMin" style={{ marginTop: 8 }} />}
      <BeforeBed min={bedPhone} />
    </div>
  );
};
