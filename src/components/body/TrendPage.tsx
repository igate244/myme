// src/components/body/TrendPage.tsx — からだの「推移」：週・月・年を、同じ折れ線で見る
//
// 前は、週（棒）・月（折れ線）・項目ごとのページ（棒と一覧）に分かれていた。ここ1か所にまとめる（2026-12-27 本人「あちこちに散らばっていてデザインは微妙」）。
// 週と月は1点が1日、年は1点が1週間の平均。押すか横になぞるとその数字が出て、それを押すとその日（年はその月）が開く。
// 月は、いちばん上に今日の一日とコンディションを重ねたグラフ（DayMonth.tsx）。選んでいる日は、下の睡眠などの線と同じ。
import React, { useEffect, useMemo, useState } from "react";
import type { BodyDay } from "../../domain/body";
import { RATING_LABELS, buildMonthGrid, formatDayLabel, formatMinutes, judgeSleep, shiftDate } from "../../domain/body";
import { phoneAverage, phoneChartTop, phoneUntil } from "../../domain/phone";
import { WEEK_NEED, YEAR_WEEKS, monthMarks, weekMeans, weeksUpTo } from "../../domain/year";
import { LINE, LINE_2, OK_COLOR, SURFACE_2, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import { niceTop, WEEK } from "./charts";
import { DayChart, GoodDays } from "./DayMonth";
import { Chips, GRID, Head, Line, LinesCard, noneStyle, Readout, Scrub, type Point } from "./lines";
import { METRICS, metricOf, type Ctx, type MetricKey } from "./metrics";
import { PHONE_HINT } from "./PhoneCard";

type Span = "week" | "month" | "year";
const SPANS: { key: Span; label: string }[] = [
  { key: "week", label: "週" },
  { key: "month", label: "月" },
  { key: "year", label: "年" },
];
type Props = {
  today: string;
  days: BodyDay[];
  ctx: Ctx;
  phoneFailed: boolean;
  /** 開いている日。はじめに選んでおく */
  selected: string;
  loading: boolean;
  onOpenDay: (date: string) => void;
  /** まだ読み込んでいない昔を見たとき、そのはじめの日を知らせる（呼び出し側が読み込み範囲を広げる） */
  onNeedFrom: (date: string) => void;
};

const known = (xs: Array<number | null>): number[] => xs.filter((v): v is number => v !== null);
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
const ym = (d: string): string => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月`;
const hour = (v: number): string => (v === 0 ? "0" : `${v / 60}時間`);

const TrendPage: React.FC<Props> = ({ today, days, ctx, phoneFailed, selected, loading, onOpenDay, onNeedFrom }) => {
  const [span, setSpan] = useState<Span>("month");
  /** 見ている範囲の終わりの日（月は、その日の入っている月） */
  const [end, setEnd] = useState(selected);
  const [pick, setPick] = useState<string | null>(selected);
  const [extra, setExtra] = useState<MetricKey | null>(null);

  /** 横にならぶ1つ1つに入る日。週と月は1日ずつ、年は7日ずつ */
  const slots = useMemo<string[][]>(() => {
    if (span === "year") return weeksUpTo(end);
    if (span === "week") return Array.from({ length: 7 }, (_, i) => [shiftDate(end, i - 6)]);
    const [y, m] = end.split("-").map(Number);
    return buildMonthGrid(y, m)
      .flat()
      .flatMap((c) => (c.date ? [[c.date]] : []));
  }, [span, end]);
  const dates = useMemo(() => slots.flat(), [slots]);
  const [from, to] = [dates[0], dates[dates.length - 1]];
  useEffect(() => {
    onNeedFrom(from);
    // 読み込む範囲は広がるだけなので、見ている範囲が変わったときに1回知らせればよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const year = span === "year";
  const read = (valueOf: (d: string) => number | null | undefined): Array<number | null> => (year ? weekMeans(slots, valueOf) : slots.map(([d]) => (d > today ? null : (valueOf(d) ?? null))));
  const score = read((d) => ctx.scores[d]?.total);
  const sleep = read((d) => byDate.get(d)?.sleepMin);
  // 年の平均には、1日分そろった日だけを入れる。週と月は、途中の日も中の抜けた点で出す
  const use = read((d) => (year ? phoneAverage([ctx.phone[d]])?.min : ctx.phone[d]?.totalMin));
  const mood = read((d) => ctx.ratings[d]);
  const metric = extra ? metricOf(extra) : null;
  const more = metric ? read((d) => (byDate.has(d) ? metric.value(byDate.get(d) as BodyDay, ctx) : null)) : [];

  const past = dates.filter((d) => d <= today);
  const slept = known(past.map((d) => byDate.get(d)?.sleepMin ?? null));
  const target = ctx.goals.sleepMin;
  const enough = slept.filter((v) => judgeSleep(v, target) === "enough").length;
  const phoneAvg = phoneAverage(past.map((d) => ctx.phone[d]));

  const lastWith = slots.reduce((a, _, i) => (sleep[i] !== null || use[i] !== null || mood[i] !== null || (span === "month" && ctx.dayRatings[slots[i][0]] !== undefined) ? i : a), -1);
  const wanted = pick === null || pick > today ? -1 : slots.findIndex((s) => s.includes(pick));
  const at = wanted >= 0 ? wanted : lastWith >= 0 ? lastWith : Math.max(0, slots.filter((s) => s[0] <= today).length - 1);
  const slot = slots[at];
  const day = slot[slot.length - 1];
  const until = !year && ctx.phone[day] ? phoneUntil(ctx.phone[day]) : "";
  const text = (v: number | null, f: (v: number) => string): string => (v === null ? "—" : f(v));
  const parts = [
    { label: "睡眠の点", value: text(score[at], (v) => String(Math.round(v))) },
    { label: "睡眠", value: text(sleep[at], formatMinutes) },
    { label: "スマホ", value: text(use[at], formatMinutes), sub: until },
    { label: "体調", value: text(mood[at], (v) => (year ? `${v.toFixed(1)} / 3` : RATING_LABELS[v])) },
    ...(metric ? [{ label: metric.label, value: text(more[at], (v) => `${metric.text(v)}${metric.unit}`) }] : []),
  ];

  const go = (next: Span, date: string): void => {
    setSpan(next);
    setEnd(date > today ? today : date);
    setPick(date);
  };
  const move = (n: 1 | -1): void => {
    const [y, m] = end.split("-").map(Number);
    const month = new Date(y, m - 1 + n, 1);
    const next = span === "week" ? shiftDate(end, n * 7) : year ? shiftDate(end, n * YEAR_WEEKS * 7) : `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-01`;
    setEnd(next > today ? today : next);
    setPick(null);
  };

  const pickAt = (i: number): void => setPick(slots[i][slots[i].length - 1] > today ? today : slots[i][slots[i].length - 1]);
  const word = span === "week" ? "週" : year ? "1年" : "月";
  const nav = { prev: `前の${word}`, next: `次の${word}`, atLatest: span === "month" ? to >= today : end >= today, onMove: move };
  const title = span === "week" ? `${md(from)}〜${md(to)}` : span === "month" ? ym(to) : `${from.slice(0, 4)}/${Number(from.slice(5, 7))}〜${to.slice(0, 4)}/${Number(to.slice(5, 7))}`;
  const label = (f: (v: number) => string) => (v: number | null): string | undefined => (span === "week" && v !== null ? f(v) : undefined);
  const points = (list: Array<number | null>, f: (v: number) => string): Point[] => list.map((v) => ({ v, label: label(f)(v) }));
  const line = (name: string, list: Array<number | null>, chart: { points: Point[]; floor: number; top: number; ticks: number[]; tickText: (v: number) => string; target?: number; plotH: number }, empty: string, side?: React.ReactNode): React.ReactNode => (
    <div style={{ marginBottom: 10 }}>
      <Head title={name}>{side}</Head>
      {known(list).length === 0 ? <div style={noneStyle}>{empty}</div> : <Line quiet={year} picked={at} {...chart} />}
    </div>
  );
  const few = year ? `1週間に${WEEK_NEED}日分たまると、線が出る` : "この間は、記録がない";
  const scoreFloor = Math.min(40, Math.floor(Math.min(...known(score), 40) / 20) * 20);
  const sleepFloor = Math.min(300, Math.floor(Math.min(...known(sleep), target - 60) / 60) * 60);
  const sleepTop = Math.max(year ? 480 : 540, Math.ceil(Math.max(...known(sleep), target + 45) / 60) * 60);
  const useTop = phoneChartTop(Math.max(...known(use), 0));
  const moreTop = metric ? niceTop(Math.max(metric.scaleMax, ...known(more))) : 1;
  const axis =
    span === "week"
      ? slots.map(([d], i) => ({ at: i, text: `${Number(d.slice(8))} ${WEEK[new Date(`${d}T00:00:00`).getDay()]}` }))
      : year
        ? monthMarks(slots).map((m) => ({ at: m.at, text: String(m.month) }))
        : [1, 5, 10, 15, 20, 25, 30].filter((n) => n <= slots.length && Math.abs(n - at - 1) > 1).map((n) => ({ at: n - 1, text: String(n) }));

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
        {SPANS.map((s) => {
          const on = s.key === span;
          return (
            <button key={s.key} type="button" aria-pressed={on} onClick={() => go(s.key, day)} style={{ all: "unset", boxSizing: "border-box", textAlign: "center", padding: "8px 0", borderRadius: 99, fontSize: "0.82rem", cursor: "pointer", fontFamily: "inherit", color: on ? TEXT_MAIN : TEXT_MUTED, background: on ? SURFACE_2 : "transparent", border: `1px solid ${on ? LINE_2 : LINE}` }}>
              {s.label}
            </button>
          );
        })}
      </div>
      {span === "month" && (
        <>
          <LinesCard title={title} {...nav}>
            <DayChart dates={dates} at={at} ratings={ctx.dayRatings} conditions={ctx.conditions} label="今日の一日とコンディションの推移。左右で選ぶ" dayText={formatDayLabel(day)} onPick={pickAt} onOpen={() => onOpenDay(day)} />
          </LinesCard>
          <GoodDays dates={dates} ratings={ctx.dayRatings} />
        </>
      )}
      <LinesCard title={span === "month" ? "睡眠・スマホ・体調" : title} {...(span === "month" ? {} : nav)}>
        <Chips
          items={[
            { label: "平均睡眠", value: slept.length === 0 ? "—" : formatMinutes(slept.reduce((a, b) => a + b, 0) / slept.length) },
            { label: `${formatMinutes(target)}以上の日`, value: slept.length === 0 ? "—" : `${enough} / ${slept.length}`, color: OK_COLOR },
            { label: "スマホの平均", value: phoneAvg === null ? "—" : formatMinutes(phoneAvg.min) },
          ]}
        />
        {loading && <div style={{ marginTop: 8, textAlign: "center", fontSize: "0.72rem", color: TEXT_MUTED }}>読み込み中…</div>}
        <Scrub count={slots.length} at={at} label="睡眠の点・睡眠・スマホの使用時間・体調の推移。左右で選ぶ" text={`${year ? `${md(slot[0])}〜${md(day)}` : formatDayLabel(day)} ${parts.map((p) => `${p.label} ${p.value === "—" ? "記録なし" : p.value}`).join("、")}`} onPick={pickAt}>
          {line("睡眠の点", score, { points: points(score, (v) => String(Math.round(v))), floor: scoreFloor, top: 100, ticks: [scoreFloor, (scoreFloor + 100) / 2, 100], tickText: String, plotH: 60 }, few, year ? "1点が1週間の平均" : undefined)}
          {line("睡眠", sleep, { points: points(sleep, formatMinutes).map((p) => ({ ...p, strong: !year && judgeSleep(p.v, target) === "enough" })), floor: sleepFloor, top: sleepTop, ticks: [sleepFloor, target, sleepTop], tickText: formatMinutes, target, plotH: 84 }, few)}
          {line("スマホの使用時間", use, { points: points(use, formatMinutes).map((p, i) => ({ ...p, open: !year && Boolean(ctx.phone[slots[i][0]] && phoneUntil(ctx.phone[slots[i][0]])) })), floor: 0, top: useTop, ticks: [0, useTop / 2, useTop], tickText: hour, plotH: 60 }, phoneFailed ? "読み込めなかった。電波の良いところで開き直してみて" : Object.keys(ctx.phone).length === 0 ? PHONE_HINT : few)}
          {line("体調", mood, { points: points(mood, () => "").map((p) => ({ v: p.v })), floor: 1, top: 3, ticks: [1, 2, 3], tickText: (v) => RATING_LABELS[v], plotH: 40 }, few)}
          {metric && line(metric.label, more, { points: points(more, metric.text), floor: metric.floor, top: moreTop, ticks: [metric.floor, (metric.floor + moreTop) / 2, moreTop], tickText: (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, ","), plotH: 60 }, few)}
          <div aria-hidden="true" style={{ ...GRID, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
            <span style={{ textAlign: "right" }}>{year ? "月" : "日"}</span>
            <div style={{ position: "relative", height: 14 }}>
              {axis.map((a) => (
                <span key={a.at} style={{ position: "absolute", left: `${((a.at + 0.5) / slots.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", color: span === "week" && a.at === at ? TEXT_MAIN : undefined }}>
                  {a.text}
                </span>
              ))}
              {span === "month" && <span style={{ position: "absolute", left: `${((at + 0.5) / slots.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", color: TEXT_MAIN, fontWeight: 700 }}>{at + 1}</span>}
            </div>
          </div>
        </Scrub>
        <Readout title={year ? `${md(slot[0])}〜${md(day)} の平均` : formatDayLabel(day)} open={year ? "この月を見る" : "この日を開く"} aria={year ? `${ym(day)}を見る` : `${formatDayLabel(day)}を開く`} onOpen={() => (year ? go("month", day) : onOpenDay(day))} parts={parts} />

        <div style={{ marginTop: 14, fontSize: "0.72rem", color: TEXT_MUTED }}>ほかの項目も並べる</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {METRICS.map((e) => {
            const on = e.key === extra;
            return (
              <button key={e.key} type="button" aria-pressed={on} onClick={() => setExtra(on ? null : e.key)} style={{ all: "unset", boxSizing: "border-box", padding: "7px 12px", borderRadius: 999, fontSize: "0.78rem", cursor: "pointer", fontFamily: "inherit", color: on ? TEXT_MAIN : TEXT_MUTED, background: on ? SURFACE_2 : "transparent", border: `1px solid ${on ? LINE_2 : LINE}` }}>
                {e.label}
              </button>
            );
          })}
        </div>
      </LinesCard>
    </>
  );
};

export default TrendPage;
