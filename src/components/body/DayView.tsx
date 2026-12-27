// src/components/body/DayView.tsx — 選んだ日のまとめと、その日の調子（3段階）
import React from "react";
import { RATING_LABELS, formatClock, formatMinutes, workoutName } from "../../domain/body";
import type { BodyDay, RoomSummary } from "../../domain/body";
import { phoneUntil, useText, type PhoneDay } from "../../domain/phone";
import type { SleepScore } from "../../domain/sleepScore";
import { cardStyle, LINE_2, SURFACE_2, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY, TWO_COLS, stepsText, sleepText, Tile, StageBar, GroupLabel } from "./charts";
import { type Item, type MetricKey } from "./metrics";
import { PHONE_HINT } from "./PhoneCard";
import { ScoreAside } from "./SleepScoreCard";

/** その日の運動の一覧（無ければ何も出さない） */
export const Workouts: React.FC<{ day: BodyDay }> = ({ day }) =>
  day.workouts.length === 0 ? null : (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>運動</div>
      {day.workouts.map((w) => (
        <div key={`${w.startMs}-${w.type}`} style={{ fontSize: "0.86rem", color: TEXT_SUB }}>
          {workoutName(w.type)}　{formatClock(w.startMs)}〜{formatClock(w.endMs)}
          {w.distanceM !== null && w.distanceM > 0 ? `　${(w.distanceM / 1000).toFixed(1)}km` : ""}
        </div>
      ))}
    </div>
  );

/** 選んだ日のまとめ：睡眠のかたまり → 活動のかたまり（調子は呼び出し側が先頭に置く） */
export const DayView: React.FC<{ day: BodyDay; room?: RoomSummary; score?: SleepScore; phone?: PhoneDay; hasPhone: boolean; phoneFailed?: boolean; onOpen: (item: Item, metric?: MetricKey) => void }> = ({ day, room, score, phone, hasPhone, phoneFailed, onOpen }) => {
  const spo2 = day.spo2Avg === null ? "—" : String(Math.round(day.spo2Avg));
  const spo2Sub = day.spo2Min !== null ? `最低 ${Math.round(day.spo2Min)}%` : undefined;
  const kcalSub =
    day.kcalActive == null ? "中継アプリ1.3で許可すると入ります" : day.kcalTotal != null ? `総消費 ${day.kcalTotal.toLocaleString("ja-JP")} kcal` : undefined;
  const phoneSub = !hasPhone
    ? phoneFailed
      ? "読み込めなかった。電波の良いところで開き直してみて"
      : PHONE_HINT
    : phone?.totalMin == null
      ? undefined
      : [phoneUntil(phone), phone.apps.slice(0, 3).map((a) => `${a.name} ${useText(a.min)}`).join("・")].filter(Boolean).join("　") || undefined;
  return (
    <>
      <GroupLabel>睡眠</GroupLabel>
      <div style={{ display: "grid", gridTemplateColumns: TWO_COLS, gap: 10 }}>
        <Tile
          wide
          onOpen={() => onOpen("sleep")}
          label="睡眠"
          value={sleepText(day)}
          aside={<ScoreAside score={score} />}
          sub={day.sleepStartMs === null ? undefined : `${formatClock(day.sleepStartMs)} 〜 ${formatClock(day.sleepEndMs)}`}
        >
          <StageBar day={day} />
        </Tile>
        <Tile onOpen={() => onOpen("sleep")} label="睡眠中の部屋" value={room ? room.tempAvg.toFixed(1) : "—"} unit="℃" sub={room ? `湿度 ${Math.round(room.humAvg)}%` : "SwitchBot を中継アプリに入れると出ます"} />
        <Tile onOpen={() => onOpen("sleep")} label="血中酸素" value={spo2} unit="%" sub={spo2Sub} />
      </div>

      <GroupLabel>活動</GroupLabel>
      <div style={{ display: "grid", gridTemplateColumns: TWO_COLS, gap: 10 }}>
        <Tile label="歩数" value={stepsText(day)} unit="歩" onOpen={() => onOpen("activity")} />
        <Tile onOpen={() => onOpen("activity")} label="活動中の消費カロリー" value={day.kcalActive == null ? "—" : day.kcalActive.toLocaleString("ja-JP")} unit="kcal" sub={kcalSub} />
        <Tile wide onOpen={() => onOpen("activity", "phone")} label="スマホ" value={formatMinutes(phone?.totalMin ?? null)} sub={phoneSub} />
      </div>
      <Workouts day={day} />
    </>
  );
};

/** その日の調子（3段階）。もう一度押すと消える */
export const RatingCard: React.FC<{ rating: number | null; onChange: (r: number | null) => void }> = ({ rating, onChange }) => (
  <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px 16px" }}>
    <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>この日の調子</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
      {[1, 2, 3].map((n) => {
        const on = rating === n;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(on ? null : n)}
            aria-pressed={on}
            style={{
              all: "unset",
              boxSizing: "border-box",
              textAlign: "center",
              padding: "12px 0",
              borderRadius: 8,
              fontSize: "0.92rem",
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
              color: on ? "#14130f" : TEXT_SUB,
              background: on ? ACCENT_BODY : SURFACE_2,
              border: `1px solid ${on ? ACCENT_BODY : LINE_2}`,
            }}
          >
            {RATING_LABELS[n]}
          </button>
        );
      })}
    </div>
  </div>
);
