// src/components/body/WeekBars.tsx — 「週」：7日分の棒グラフ
import React, { useMemo, useState } from "react";
import { RATING_LABELS, normalizeBodyDayPlain, formatDayLabel, formatMinutes } from "../../domain/body";
import type { BodyDay } from "../../domain/body";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { cardStyle, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import { ACCENT_BODY, WEEK, niceTop, AXIS_W, SLEEP_TARGET, STEPS_TARGET, BarChart, NavButton } from "./charts";

const pad2 = (n: number): string => String(n).padStart(2, "0");
export const toDateStr = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/** 「2026-11-16」に n 日足す（引くときは負の数） */
const addDays = (date: string, n: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  return toDateStr(new Date(y, m - 1, d + n));
};

/** 7日分の棒グラフ（縦軸＋数字。左が古い日。押すとその日を開く）。‹ › で1週間ずつ前後する。初期は今日までの7日 */
export const WeekBars: React.FC<{ days: BodyDay[]; ratings: RatingMap; selected: string; loading: boolean; onPick: (date: string) => void; onNeedFrom: (date: string) => void }> = ({ days, ratings, selected, loading, onPick, onNeedFrom }) => {
  const today = toDateStr(new Date());
  const [end, setEnd] = useState<string>(today);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  // 記録が無い日も空の棒として並べる（日付がずれないように）
  const week: BodyDay[] = dates.map((date) => byDate.get(date) ?? normalizeBodyDayPlain(date, undefined));
  const oldest = days.length > 0 ? days[days.length - 1].date : today;
  const move = (delta: number): void => {
    const next = addDays(end, delta * 7);
    if (next > today) return;
    setEnd(next);
    const start = addDays(next, -6);
    if (start < oldest) onNeedFrom(start);
  };
  const atLatest = end >= today;
  const label = (date: string): string => `${Number(date.split("-")[1])}/${Number(date.split("-")[2])}`;
  const stepsTop = niceTop(Math.max(STEPS_TARGET * 1.5, ...week.map((d) => d.steps ?? 0)));
  const sleepTop = Math.max(540, Math.ceil(Math.max(0, ...week.map((d) => d.sleepMin ?? 0)) / 60) * 60);
  const chart = (title: string, value: (d: BodyDay) => number | null, top: number, ticks: number[], tickText: (v: number) => string, text: (v: number) => string, target?: number) => (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 6 }}>{title}</div>
      <BarChart
        plotH={64}
        floor={0}
        top={top}
        ticks={ticks}
        tickText={tickText}
        target={target}
        bars={week.map((d) => {
          const v = value(d);
          return { key: d.date, v, label: v === null ? undefined : text(v) || undefined, on: d.date === selected, aria: `${formatDayLabel(d.date)}を開く`, onClick: () => onPick(d.date) };
        })}
      />
    </div>
  );
  return (
    <div style={{ ...cardStyle, marginBottom: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center" }}>
        <NavButton label="‹" disabled={false} onClick={() => move(-1)} aria="前の週" />
        <div style={{ textAlign: "center", fontSize: "1rem", fontWeight: 600, color: TEXT_MAIN }}>
          {label(dates[0])} 〜 {label(dates[6])}
          {atLatest && <span style={{ fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED }}>　直近</span>}
        </div>
        <NavButton label="›" disabled={atLatest} onClick={() => move(1)} aria="次の週" />
      </div>
      {loading && <div style={{ textAlign: "center", fontSize: "0.72rem", color: TEXT_MUTED }}>読み込み中…</div>}
      {chart("歩数", (d) => d.steps, stepsTop, [0, STEPS_TARGET, stepsTop], (v) => v.toLocaleString("ja-JP"), (v) => v.toLocaleString("ja-JP"), STEPS_TARGET)}
      {chart("睡眠", (d) => d.sleepMin, sleepTop, [0, SLEEP_TARGET, sleepTop], formatMinutes, formatMinutes, SLEEP_TARGET)}
      {chart("調子", (d) => ratings[d.date] ?? null, 3, [1, 2, 3], (v) => RATING_LABELS[v] ?? "", () => "")}
      <div style={{ display: "grid", gridTemplateColumns: `${AXIS_W} minmax(0, 1fr)`, gap: 6, marginTop: 8 }}>
        <span />
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))`, gap: 3 }}>
          {week.map((d) => {
            const [y, m, dd] = d.date.split("-").map(Number);
            const on = d.date === selected;
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => onPick(d.date)}
                style={{ all: "unset", boxSizing: "border-box", textAlign: "center", padding: "6px 0", fontSize: "0.66rem", lineHeight: 1.4, cursor: "pointer", color: on ? ACCENT_BODY : TEXT_MUTED, fontWeight: on ? 700 : 400, fontFamily: "inherit" }}
              >
                {m}/{dd}
                <br />
                {WEEK[new Date(y, m - 1, dd).getDay()]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
