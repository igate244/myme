// src/components/body/MetricPages.tsx — 項目を詳しく見る画面（睡眠・活動・調子）
import React, { useState } from "react";
import { formatClock, formatDayLabel, formatMinutes } from "../../domain/body";
import type { BodyDay, RoomSummary } from "../../domain/body";
import { phoneBeforeBed } from "../../domain/phone";
import { cardStyle, LINE, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Workouts } from "./DayView";
import { PHONE_HINT, PhoneApps } from "./PhoneCard";
import { ScoreAside, ScoreCard } from "./SleepScoreCard";
import { SleepTimeline } from "./SleepTimeline";
import { ACCENT_BODY, TWO_COLS, sleepText, niceTop, BarChart, Tile, StageBar } from "./charts";
import { type Ctx, type MetricKey, type Metric, ACTIVITY_ITEMS, metricOf, SLEEP_ITEMS, PERIODS } from "./metrics";

/** 睡眠中の室温が高めの晩と低めの晩で、睡眠がどう違うか（記録が6晩たまってから出す） */
const RoomLink: React.FC<{ days: BodyDay[]; ctx: Ctx }> = ({ days, ctx }) => {
  const nights = days
    .map((d) => ({ d, r: ctx.room[d.date] }))
    .filter((x): x is { d: BodyDay; r: RoomSummary } => x.r !== undefined && x.d.sleepMin !== null && x.d.sleepMin > 0);
  if (nights.length < 6) {
    return (
      <div style={{ ...cardStyle, marginBottom: 0, fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
        睡眠と室温の関係は、部屋の記録がついた晩が6晩たまると出ます（いま{nights.length}晩）。
      </div>
    );
  }
  const sorted = [...nights].sort((a, b) => a.r.tempAvg - b.r.tempAvg);
  const half = Math.floor(sorted.length / 2);
  const low = sorted.slice(0, half);
  const high = sorted.slice(sorted.length - half);
  const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
  const col = (title: string, xs: typeof nights) => {
    const deep = xs.filter((x) => x.d.deepMin !== null).map((x) => ((x.d.deepMin as number) / (x.d.sleepMin as number)) * 100);
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{title}（{xs.length}晩）</div>
        <div style={{ fontSize: "0.82rem", color: TEXT_SUB, marginTop: 2 }}>
          {avg(xs.map((x) => x.r.tempAvg)).toFixed(1)}℃ ／ 湿度 {Math.round(avg(xs.map((x) => x.r.humAvg)))}%
        </div>
        <div style={{ fontSize: "1rem", color: TEXT_MAIN, marginTop: 6 }}>{formatMinutes(Math.round(avg(xs.map((x) => x.d.sleepMin as number))))}</div>
        <div style={{ fontSize: "0.78rem", color: TEXT_SUB, marginTop: 2 }}>深い睡眠 {deep.length === 0 ? "—" : `${Math.round(avg(deep))}%`}</div>
      </div>
    );
  };
  return (
    <div style={{ ...cardStyle, marginBottom: 0 }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600, marginBottom: 10 }}>室温と睡眠</div>
      <div style={{ display: "grid", gridTemplateColumns: TWO_COLS, gap: 14 }}>
        {col("低めの晩", low)}
        {col("高めの晩", high)}
      </div>
    </div>
  );
};

/** 1つの項目を詳しく見る：選んだ日・期間の推移・平均/最高/最低・日ごとの一覧 */
export const MetricDetail: React.FC<{ metric: Metric; days: BodyDay[]; ctx: Ctx; day: BodyDay; onPick: (date: string) => void; hideTile?: boolean; between?: React.ReactNode }> = ({
  hideTile,
  between,
  metric,
  days,
  ctx,
  day,
  onPick,
}) => {
  const [period, setPeriod] = useState(30);
  const list = days.slice(0, Math.min(period, days.length));
  const withV = list.map((d) => ({ d, v: metric.value(d, ctx) }));
  const values = withV.map((x) => x.v).filter((v): v is number => v !== null);
  const avg = values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
  const max = values.length === 0 ? null : Math.max(...values);
  const min = values.length === 0 ? null : Math.min(...values);
  const todayV = metric.value(day, ctx);
  const scaleTop = metric.top ? metric.top(max ?? 0) : niceTop(Math.max(metric.scaleMax, max ?? 0));
  const ticks = metric.ticks ?? (metric.target !== undefined ? [metric.floor, metric.target, scaleTop] : [metric.floor, (metric.floor + scaleTop) / 2, scaleTop]);
  const axisText = (v: number): string => (metric.axis ? metric.axis(v) : metric.text(v));
  const bars = [...withV].reverse(); // 左が古い日
  const showNumbers = bars.length <= 7 && metric.key !== "rating";
  const stat = (label: string, v: number | null) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>{label}</div>
      <div style={{ fontSize: "0.95rem", marginTop: 2, color: TEXT_MAIN, wordBreak: "break-word" }}>{v === null ? "—" : metric.text(v)}</div>
    </div>
  );
  return (
    <>
      {!hideTile && (
        <Tile label={`${formatDayLabel(day.date)}の${metric.label}`} value={todayV === null ? "—" : metric.text(todayV)} unit={metric.unit} sub={(metric.tileSub ?? metric.sub)(day, ctx) || undefined} />
      )}
      {between}

      <div style={{ ...cardStyle, marginBottom: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
          {PERIODS.map((p) => {
            const on = p.n === period;
            return (
              <button
                key={p.n}
                type="button"
                onClick={() => setPeriod(p.n)}
                aria-pressed={on}
                style={{ all: "unset", boxSizing: "border-box", textAlign: "center", padding: "8px 0", borderRadius: 8, fontSize: "0.82rem", cursor: "pointer", fontFamily: "inherit", color: on ? TEXT_MAIN : TEXT_MUTED, background: on ? SURFACE_2 : "transparent", border: `1px solid ${on ? LINE_2 : "transparent"}` }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 14 }}>
          <BarChart
            floor={metric.floor}
            top={scaleTop}
            ticks={ticks}
            tickText={axisText}
            target={metric.target}
            gap={bars.length > 30 ? 1 : 3}
            bars={bars.map(({ d, v }) => ({
              key: d.date,
              v,
              label: showNumbers && v !== null ? metric.text(v) : undefined,
              on: d.date === day.date,
              aria: `${formatDayLabel(d.date)}を開く`,
              onClick: () => onPick(d.date),
            }))}
          >
            {bars.length > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: "0.68rem", color: TEXT_MUTED }}>
                <span>{formatDayLabel(bars[0].d.date)}</span>
                <span>{formatDayLabel(bars[bars.length - 1].d.date)}</span>
              </div>
            )}
          </BarChart>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
          {stat("平均", avg)}
          {stat("最高", max)}
          {stat("最低", min)}
        </div>
      </div>

      <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px 6px" }}>
        <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600, paddingBottom: 6 }}>日ごと</div>
        {withV.map(({ d, v }) => (
          <button
            key={d.date}
            type="button"
            onClick={() => onPick(d.date)}
            style={{ all: "unset", boxSizing: "border-box", width: "100%", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr)", gap: 8, alignItems: "baseline", padding: "12px 2px", borderTop: `1px solid ${LINE}`, cursor: "pointer", color: d.date === day.date ? ACCENT_BODY : TEXT_MAIN, fontFamily: "inherit" }}
          >
            <span style={{ fontSize: "0.88rem" }}>{formatDayLabel(d.date)}</span>
            <span style={{ fontSize: "0.88rem", textAlign: "right" }}>
              {v === null ? "—" : metric.text(v)}
              {v !== null && metric.unit && <span style={{ color: TEXT_MUTED, fontSize: "0.7rem" }}> {metric.unit}</span>}
            </span>
            <span style={{ fontSize: "0.78rem", textAlign: "right", color: TEXT_SUB, wordBreak: "break-word" }}>{metric.sub(d, ctx)}</span>
          </button>
        ))}
      </div>
    </>
  );
};

/** 睡眠に関わるものを1ページに集めた画面：その晩のまとめ → 室温と睡眠の関係 → 項目を選んで推移を見る */
export const SleepPage: React.FC<{ days: BodyDay[]; ctx: Ctx; day: BodyDay; onPick: (date: string) => void }> = ({ days, ctx, day, onPick }) => {
  const [item, setItem] = useState<MetricKey>("sleep");
  const room = ctx.room[day.date];
  const deepPct = metricOf("deepPct").value(day, ctx);
  return (
    <>
      <Tile
        wide
        label={`${formatDayLabel(day.date)}の睡眠`}
        value={sleepText(day)}
        aside={<ScoreAside score={ctx.scores[day.date]} />}
        sub={day.sleepStartMs === null ? undefined : `${formatClock(day.sleepStartMs)} 〜 ${formatClock(day.sleepEndMs)}${deepPct === null ? "" : `　深い睡眠 ${Math.round(deepPct)}%`}`}
      >
        <StageBar day={day} />
      </Tile>
      <ScoreCard score={ctx.scores[day.date]} bedPhone={phoneBeforeBed(day, ctx.phone[day.date])} />
      <SleepTimeline day={day} samples={ctx.samples} />
      <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {[
          { label: "心拍", value: day.hrSleepAvg == null ? "—" : String(day.hrSleepAvg), unit: "" },
          { label: "血中酸素", value: day.spo2Avg === null ? "—" : String(Math.round(day.spo2Avg)), unit: "%" },
          { label: "室温", value: room ? room.tempAvg.toFixed(1) : "—", unit: "℃" },
          { label: "湿度", value: room ? String(Math.round(room.humAvg)) : "—", unit: "%" },
        ].map((x) => (
          <div key={x.label} style={{ minWidth: 0 }}>
            <div style={{ fontSize: "0.68rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{x.label}</div>
            <div style={{ marginTop: 4, fontSize: "1.05rem", fontWeight: 600, color: TEXT_MAIN, whiteSpace: "nowrap" }}>
              {x.value}
              {x.value !== "—" && x.unit && <span style={{ fontSize: "0.68rem", fontWeight: 400, color: TEXT_MUTED }}>{x.unit}</span>}
            </div>
          </div>
        ))}
      </div>

      <RoomLink days={days} ctx={ctx} />

      <div data-side-scroll style={{ display: "flex", gap: 8, overflowX: "auto", padding: "2px 0 4px", scrollbarWidth: "none" }}>
        {SLEEP_ITEMS.map((it) => {
          const on = it.key === item;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => setItem(it.key)}
              aria-pressed={on}
              style={{ all: "unset", boxSizing: "border-box", flexShrink: 0, padding: "7px 13px", borderRadius: 999, fontSize: "0.8rem", cursor: "pointer", fontFamily: "inherit", color: on ? TEXT_MAIN : TEXT_MUTED, background: on ? SURFACE_2 : "transparent", border: `1px solid ${on ? LINE_2 : LINE}` }}
            >
              {it.label}
            </button>
          );
        })}
      </div>
      <MetricDetail key={item} hideTile metric={metricOf(item)} days={days} ctx={ctx} day={day} onPick={onPick} />
    </>
  );
};

/** 活動に関わるものを1ページに集めた画面：歩数・カロリー・スマホを切り替えて推移を見る → その日の運動（スマホは、よく使ったアプリ） */
export const ActivityPage: React.FC<{ days: BodyDay[]; ctx: Ctx; day: BodyDay; onPick: (date: string) => void; first?: MetricKey }> = ({ days, ctx, day, onPick, first = "steps" }) => {
  const [item, setItem] = useState<MetricKey>(first);
  return (
    <>
      <div data-side-scroll style={{ display: "flex", gap: 8, overflowX: "auto", padding: "2px 0 4px", scrollbarWidth: "none" }}>
        {ACTIVITY_ITEMS.map((it) => {
          const on = it.key === item;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => setItem(it.key)}
              aria-pressed={on}
              style={{ all: "unset", boxSizing: "border-box", flexShrink: 0, padding: "7px 13px", borderRadius: 999, fontSize: "0.8rem", cursor: "pointer", fontFamily: "inherit", color: on ? TEXT_MAIN : TEXT_MUTED, background: on ? SURFACE_2 : "transparent", border: `1px solid ${on ? LINE_2 : LINE}` }}
            >
              {it.label}
            </button>
          );
        })}
      </div>
      {item === "phone" && Object.keys(ctx.phone).length === 0 ? (
        <div style={{ ...cardStyle, marginBottom: 0, fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.7 }}>スマホの使用時間は、{PHONE_HINT}。</div>
      ) : (
        <MetricDetail key={item} metric={metricOf(item)} days={days} ctx={ctx} day={day} onPick={onPick} between={item === "phone" ? <PhoneApps phone={ctx.phone[day.date]} /> : undefined} />
      )}
      {item !== "phone" && <Workouts day={day} />}
    </>
  );
};
