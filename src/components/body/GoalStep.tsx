// src/components/body/GoalStep.tsx — 睡眠の長さ・スマホの使用時間の目標を、15分ずつ変える行（からだの「今日」）
import React from "react";
import { DEFAULT_GOALS, GOAL_RANGE, stepGoal, type GoalKey } from "../../domain/dayGoals";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { dayGoalsQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { errorTextStyle, NUM, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const LABEL: Record<GoalKey, string> = { sleepMin: "睡眠の目標", phoneMin: "スマホの目標（平日）", phoneOffMin: "スマホの目標（土日）" };

const GoalStep: React.FC<{ goal: GoalKey; style?: React.CSSProperties }> = ({ goal, style }) => {
  const store = useLifeStore();
  const goals = useLiveOr(dayGoalsQ, DEFAULT_GOALS);
  const { error, run } = useSaving();
  const now = goals[goal];
  const button = (dir: 1 | -1): React.ReactNode => {
    const end = now === GOAL_RANGE[goal][dir === 1 ? "max" : "min"];
    return (
      <button type="button" disabled={end} aria-label={`${LABEL[goal]}を15分${dir === 1 ? "長く" : "短く"}`} onClick={() => void run(() => store.changeDayGoals((g) => stepGoal(g, goal, dir)), "目標を保存できなかった。もう一度押してみて")} style={{ width: 44, height: 44, padding: 0, background: "transparent", border: "none", fontSize: "1.15rem", lineHeight: 1, color: end ? TEXT_MUTED : TEXT_MAIN, opacity: end ? 0.4 : 1 }}>
        {dir === 1 ? "＋" : "−"}
      </button>
    );
  };
  return (
    <>
      <div role="group" aria-label={LABEL[goal]} style={{ display: "flex", alignItems: "center", paddingLeft: 12, borderRadius: 10, background: SURFACE_2, fontSize: "0.8rem", color: TEXT_SUB, ...style }}>
        <span style={{ flex: 1, minWidth: 0 }}>{LABEL[goal]}</span>
        {button(-1)}
        <span aria-live="polite" style={{ minWidth: "3rem", textAlign: "center", fontSize: "0.98rem", color: TEXT_MAIN, ...NUM }}>{Math.floor(now / 60)}:{String(now % 60).padStart(2, "0")}</span>
        {button(1)}
      </div>
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "6px 0 0" }}>{error}</div>}
    </>
  );
};

export default GoalStep;
