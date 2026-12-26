// src/components/home/MoodPanel.tsx — ホームの調子と、その朝の睡眠の点（2026-12-27、前の MoodRow と SleepLine を1つに）
//
// 調子は1回押すと付き、同じものをもう一度押すと消える（日記・からだの画面と同じ記録）。
// 横に払うか ‹ › で前の日も見て付けられる（本人の希望）。どの日に付けているかを間違えないよう、上に日付を出し、今日でない間は色を変えて「今日へ」を出す。
// ホームを離れる・5分より長く裏に置く・日をまたぐと、今日に戻る（前の日のまま押して、違う日に付けないように）。
import React, { useEffect, useState } from "react";
import { RATING_LABELS, formatDayLabel, formatMinutes, shiftDate } from "../../domain/body";
import { slideIn, useSwipeDays } from "../../hooks/useSwipeDays";
import { useToday } from "../../hooks/useToday";
import { BODY_SHOW_DAYS, type BodyView, useRatings } from "../hibi/BodyRow";
import { ACCENT, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Icon } from "./parts";

const MOUTH: Record<number, string> = { 1: "M8.5 16.5c1.8-2 5.2-2 7 0", 2: "M8.8 15.5h6.4", 3: "M8 14.2c1.8 2.9 6.2 2.9 8 0" };
const AWAY_MS = 5 * 60_000;

const Arrow: React.FC<{ label: string; mark: string; disabled: boolean; onClick: () => void }> = ({ label, mark, disabled, onClick }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} style={{ width: 48, height: 34, padding: 0, flexShrink: 0, background: "transparent", border: "none", fontSize: "1.2rem", lineHeight: 1, color: disabled ? LINE_2 : TEXT_SUB }}>
    {mark}
  </button>
);

const MoodPanel: React.FC<{ data: BodyView; onSleep: (date: string) => void }> = ({ data, onSleep }) => {
  const { ratings, changeRating } = useRatings();
  const [picked, setPicked] = useState<string | null>(null); // null は今日
  const [slide, setSlide] = useState<0 | 1 | -1>(0);
  const reset = (): void => {
    setPicked(null);
    setSlide(0);
  };
  const today = useToday((_, backMs) => {
    if (backMs > AWAY_MS) reset();
  });
  useEffect(reset, [today]);
  const date = picked ?? today;
  const past = date !== today;
  const oldest = shiftDate(today, -BODY_SHOW_DAYS);
  const move = (n: 1 | -1): void => {
    const next = shiftDate(date, n);
    if (next > today || next < oldest) return;
    setSlide(n);
    setPicked(next === today ? null : next);
  };
  const swipe = useSwipeDays(move);
  const min = data.body.find((d) => d.date === date)?.sleepMin ?? 0;
  const total = data.scores[date]?.total ?? null;
  return (
    <div role="group" aria-label={past ? `${formatDayLabel(date)}の調子` : "今日の調子"} {...swipe} style={{ touchAction: "pan-y", margin: "-6px 0 0", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 2 }}>
        <Arrow label="前の日の調子" mark="‹" disabled={date <= oldest} onClick={() => move(-1)} />
        <div aria-live="polite" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: past ? "0.86rem" : "0.76rem", fontWeight: past ? 700 : 400, color: past ? ACCENT : TEXT_MUTED }}>{past ? `${formatDayLabel(date)}の調子` : "今日の調子"}</span>
          {past && (
            <button type="button" onClick={() => { setSlide(1); setPicked(null); }} style={{ background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 99, padding: "4px 11px", fontSize: "0.74rem", color: TEXT_SUB }}>
              今日へ
            </button>
          )}
        </div>
        <Arrow label="次の日の調子" mark="›" disabled={!past} onClick={() => move(1)} />
      </div>
      <div key={date} style={{ animation: slideIn(slide) }}>
        <div style={{ display: "flex", gap: 8 }}>
          {[1, 2, 3].map((n) => {
            const on = ratings[date] === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={on}
                aria-label={`調子：${RATING_LABELS[n]}`}
                onClick={() => changeRating(date, on ? null : n)}
                style={{ flex: 1, minWidth: 0, height: 46, padding: 0, border: "none", borderRadius: 99, background: on ? ACCENT : SURFACE_2, color: on ? "#1a160f" : TEXT_SUB, fontSize: "0.82rem", fontWeight: on ? 800 : 500, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, whiteSpace: "nowrap" }}
              >
                <Icon color={on ? "#1a160f" : TEXT_SUB} size={23}>
                  <circle cx="12" cy="12" r="9.2" />
                  <path d={`M9 9.6v.8M15 9.6v.8${MOUTH[n]}`} />
                </Icon>
                {RATING_LABELS[n]}
              </button>
            );
          })}
        </div>
        {/* 今朝の記録がまだ届いていない・付けて寝なかった今日は、何も出さない（催促しない）。押すとその日の点の内訳 */}
        {min > 0 ? (
          <button
            type="button"
            onClick={() => onSleep(date)}
            style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 10, width: "100%", height: 36, padding: "10px 8px 0", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", lineHeight: 1.3, whiteSpace: "nowrap" }}
          >
            <span>{past ? "前の晩の睡眠" : "昨夜の睡眠"}</span>
            <span style={{ color: TEXT_MAIN, fontSize: "0.86rem" }}>{formatMinutes(min)}</span>
            {total !== null && (
              <span>
                <span style={{ color: TEXT_MAIN, fontSize: "0.86rem" }}>{total}</span> 点
              </span>
            )}
            <span aria-hidden="true">›</span>
          </button>
        ) : past ? (
          <div style={{ height: 36, paddingTop: 12, boxSizing: "border-box", textAlign: "center", color: TEXT_MUTED, fontSize: "0.76rem", lineHeight: 1.3 }}>睡眠の記録なし</div>
        ) : null}
      </div>
    </div>
  );
};

export default MoodPanel;
