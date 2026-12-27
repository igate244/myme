// src/components/body/DayMonth.tsx — からだの「推移」の月：今日の一日（自分で付けた1〜4）とコンディション（計算の点）を1つのグラフに重ねる
//
// 2026-12-27 本人「一日の満足度とコンディションは重ねられる？」→ 同じ日の夜「重ねるのは見にくい」。形を描き直している途中。左の1〜4と右の25〜100を同じ高さにそろえる。
// 下の「3・4の日にあったこと」は、日数を並べるだけ（因果は言わない）。
import React, { useMemo } from "react";
import { lineRuns } from "../../domain/body";
import type { Condition } from "../../domain/condition";
import { familyDates, familyWords, GOOD_EACH, GOOD_NEED, goodDays, readDates, todoDates, type DayRatings } from "../../domain/dayRating";
import { diaryQ, familyMembersQ, peopleQ, readingLogQ, todosQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { ACCENT, cardStyle, LINE, LINE_2, OK_COLOR, SOLID, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Curve } from "./Curve";
import { noneStyle, Readout, Scrub } from "./lines";

const BAR_H = 60;
const CURVE_H = 76;
/** 右に目盛りの字 */
const COLS = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 1.5rem", gap: 8 } as const;
/** 1〜4の濃さ（棒の高さと同じ向き） */
const DEEP = [0, 0.34, 0.5, 0.74, 1];

const average = (list: Array<number | null>): number | null => {
  const v = list.filter((x): x is number => x !== null);
  return v.length === 0 ? null : v.reduce((a, b) => a + b, 0) / v.length;
};
const Name: React.FC<{ color: string; name: string; right: string | null }> = ({ color, name, right }) => (
  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, fontSize: "0.76rem", color: TEXT_SUB }}>
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span aria-hidden style={{ width: 7, height: 7, borderRadius: 99, background: color }} />{name}</span>
    {right && <span style={{ color: TEXT_MUTED, fontSize: "0.7rem" }}>{right}</span>}
  </div>
);

type ChartProps = { dates: string[]; at: number; ratings: DayRatings; conditions: Record<string, Condition>; label: string; dayText: string; onPick: (i: number) => void; onOpen: () => void };

/** 上に今日の一日の棒、下にコンディションの線。重ねずに、同じ日を縦にそろえる */
const Stacked: React.FC<ChartProps> = ({ dates, at, ratings, conditions, label, dayText, onPick }) => {
  const day = dates.map((d) => ratings[d] ?? null);
  const cond = dates.map((d) => conditions[d]?.total ?? null);
  const open = dates.map((d) => conditions[d]?.open ?? false);
  const x = (i: number): number => ((i + 0.5) / dates.length) * 100;
  const known = cond.filter((v): v is number => v !== null);
  const floor = known.length === 0 ? 50 : Math.min(50, Math.floor(Math.min(...known) / 25) * 25);
  const y = (v: number): number => (1 - (v - floor) / (100 - floor)) * CURVE_H;
  const runs = lineRuns(cond.map((v, i) => (open[i] ? null : v)));
  const inLine = new Set(runs.filter((r) => r.length > 1).flat());
  const [mean, meanCond] = [average(day), average(cond)];
  const strip = <span aria-hidden style={{ position: "absolute", left: `${x(at)}%`, top: -6, bottom: -6, width: `${100 / dates.length + 1.2}%`, transform: "translateX(-50%)", borderRadius: 6, background: "rgba(255,244,224,0.07)" }} />;
  return (
    <Scrub count={dates.length} at={at} columns={COLS} label={label} text={`${dayText} 一日 ${day[at] ?? "記録なし"}、コンディション ${cond[at] ?? "記録なし"}`} onPick={onPick}>
      <Name color={ACCENT} name="今日の一日" right={mean === null ? null : `平均 ${mean.toFixed(1)}`} />
      <div style={{ ...COLS, padding: "12px 0 8px" }}>
        <div style={{ position: "relative", height: BAR_H, minWidth: 0 }}>
          {strip}
          {day.map((v, i) => (
            <span key={i} aria-hidden style={{ position: "absolute", left: `${x(i)}%`, bottom: 0, width: `${62 / dates.length}%`, maxWidth: 9, height: v === null ? 3 : (v / 4) * BAR_H, transform: "translateX(-50%)", borderRadius: 99, background: v === null ? LINE_2 : ACCENT, opacity: v === null ? 1 : DEEP[v] }} />
          ))}
        </div>
        <div aria-hidden style={{ position: "relative", fontSize: "0.62rem", lineHeight: "12px", color: TEXT_MUTED }}>
          <span style={{ position: "absolute", top: -3 }}>4</span>
          <span style={{ position: "absolute", top: BAR_H * 0.75 - 6 }}>1</span>
        </div>
      </div>
      <div style={{ marginTop: 12 }}><Name color={OK_COLOR} name="コンディション" right={meanCond === null ? null : `平均 ${Math.round(meanCond)}`} /></div>
      {known.length === 0 ? <div style={noneStyle}>この月は、点の出た日がない</div> : (
        <div style={{ ...COLS, padding: "14px 0 12px" }}>
          <div style={{ position: "relative", height: CURVE_H, minWidth: 0 }}>
            {strip}
            {[floor, 100].map((v) => <span key={v} aria-hidden style={{ position: "absolute", left: 0, right: 0, top: y(v), height: 1, background: LINE }} />)}
            <Curve runs={runs.filter((r) => r.length > 1).map((r) => r.map((i) => [x(i), y(cond[i] as number)] as const))} height={CURVE_H} color={OK_COLOR} />
            {cond.map((v, i) => {
              if (v === null || (i !== at && !open[i] && inLine.has(i))) return null;
              const size = i === at || open[i] ? 9 : 4;
              return <span key={i} aria-hidden style={{ position: "absolute", left: `${x(i)}%`, top: y(v), width: size, height: size, margin: `${-size / 2}px 0 0 ${-size / 2}px`, boxSizing: "border-box", borderRadius: 99, background: open[i] ? SOLID : OK_COLOR, border: open[i] ? `2px solid ${OK_COLOR}` : undefined, boxShadow: i === at ? `0 0 0 4px ${OK_COLOR}2e` : undefined }} />;
            })}
          </div>
          <div aria-hidden style={{ position: "relative", fontSize: "0.62rem", lineHeight: "12px", color: TEXT_MUTED }}>
            {[floor, 100].map((v) => <span key={v} style={{ position: "absolute", top: y(v) - 6 }}>{v}</span>)}
          </div>
        </div>
      )}
      <div aria-hidden style={{ ...COLS, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
        <div style={{ position: "relative", height: 14 }}>
          {[1, 5, 10, 15, 20, 25, 30, at + 1].filter((n, k, all) => n <= dates.length && (k === all.length - 1 || Math.abs(n - at - 1) > 2)).map((n) => (
            <span key={n} style={{ position: "absolute", left: `${x(n - 1)}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", ...(n === at + 1 ? { color: TEXT_MAIN, fontWeight: 700 } : {}) }}>{n}</span>
          ))}
        </div>
      </div>
    </Scrub>
  );
};

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
/** 案B：カレンダー。マスの濃さが今日の一日、下の細い線がコンディション */
const Calendar: React.FC<ChartProps> = ({ dates, at, ratings, conditions, onPick }) => {
  const first = new Date(`${dates[0]}T00:00:00`).getDay();
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 14, marginBottom: 12, fontSize: "0.7rem", color: TEXT_MUTED }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>今日の一日{[1, 2, 3, 4].map((v) => <span key={v} style={{ width: 11, height: 11, borderRadius: 4, background: ACCENT, opacity: DEEP[v] * 0.85 }} />)}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 16, height: 3, borderRadius: 9, background: OK_COLOR }} />コンディション</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
        {WEEK.map((w) => <span key={w} style={{ textAlign: "center", fontSize: "0.64rem", color: TEXT_MUTED }}>{w}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`e${i}`} />)}
        {dates.map((d, i) => {
          const v = ratings[d];
          const c = conditions[d]?.total ?? null;
          return (
            <button key={d} type="button" aria-pressed={i === at} aria-label={`${Number(d.slice(8))}日 一日 ${v ?? "記録なし"}、コンディション ${c ?? "記録なし"}`} onClick={() => onPick(i)} style={{ position: "relative", aspectRatio: "1 / 1.08", padding: 0, border: "none", borderRadius: 11, overflow: "hidden", background: v ? `rgba(228,197,156,${DEEP[v] * 0.8})` : "rgba(255,244,224,0.035)", outline: i === at ? `1.5px solid ${TEXT_MAIN}` : undefined, outlineOffset: 1.5, color: v && v >= 3 ? "#1a160f" : TEXT_SUB, fontSize: "0.82rem", fontVariantNumeric: "tabular-nums", fontWeight: i === at ? 600 : 400 }}>
              <span style={{ position: "relative", top: -3 }}>{Number(d.slice(8))}</span>
              {c !== null && <span style={{ position: "absolute", left: 6, right: 6, bottom: 6, height: 3, borderRadius: 9, background: v && v >= 3 ? "rgba(26,22,15,0.22)" : LINE_2 }}><span style={{ display: "block", height: "100%", width: `${c}%`, borderRadius: 9, background: v && v >= 3 ? "#2f7a55" : OK_COLOR }} /></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const DayChart: React.FC<ChartProps> = (props) => {
  const { dates, at, ratings, conditions, dayText, onOpen } = props;
  const [mine, now] = [ratings[dates[at]] ?? null, conditions[dates[at]]?.total ?? null];
  if (dates.every((d) => ratings[d] === undefined && (conditions[d]?.total ?? null) === null)) return <div style={{ ...noneStyle, textAlign: "center", padding: "16px 0 6px" }}>この月は、今日の一日もコンディションも記録がない</div>;
  return (
    <>
      {localStorage.getItem("graph") === "B" ? <Calendar {...props} /> : <Stacked {...props} />}
      <Readout
        title={dayText}
        open="この日を開く"
        aria={`${dayText}の一日とコンディション。この日を開く`}
        onOpen={onOpen}
        parts={[
          { label: "一日", value: mine === null ? "—" : String(mine), color: ACCENT },
          { label: "コンディション", value: now === null ? "—" : String(now), color: OK_COLOR, sub: now !== null && conditions[dates[at]].open ? "スマホは途中までの分" : undefined },
        ]}
      />
    </>
  );
};

const Bar: React.FC<{ n: number; of: number; main?: boolean }> = ({ n, of, main }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
    <span aria-hidden style={{ flex: 1, minWidth: 8, height: 7, borderRadius: 99, background: LINE_2, overflow: "hidden" }}>
      <span style={{ display: "block", height: "100%", width: `${(n / of) * 100}%`, borderRadius: 99, background: main ? ACCENT : TEXT_MUTED }} />
    </span>
    <span style={{ flexShrink: 0, fontSize: "0.74rem", color: main ? TEXT_MAIN : TEXT_MUTED, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{n} / {of}日</span>
  </span>
);

/** その月に1〜4を付けた日を、3・4と1・2に分けて、あったことの日数をならべる */
export const GoodDays: React.FC<{ dates: string[]; ratings: DayRatings }> = ({ dates, ratings }) => {
  const diary = useLive(diaryQ).data;
  const members = useLive(familyMembersQ).data;
  const people = useLive(peopleQ).data;
  const todos = useLive(todosQ).data;
  const books = useLive(readingLogQ).data;
  const facts = useMemo(
    () => ({
      family: diary && members ? familyDates(diary, familyWords(members, people?.people)) : undefined,
      todo: todos && todoDates(todos),
      read: books && readDates(books.books),
    }),
    [diary, members, people, todos, books],
  );
  const g = goodDays(dates, ratings, facts);
  if (g.rated === 0) return null;
  const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1.75fr) minmax(0, 1.35fr)", gap: 12, alignItems: "center" };
  const wait = g.rated < GOOD_NEED ? `今日の一日が${GOOD_NEED}日分たまると出る（この月は${g.rated}日）` : !g.ready ? `3・4の日と、1・2の日が${GOOD_EACH}日ずつたまると出る（いま ${g.good}日と${g.other}日）` : g.rows.length === 0 ? "この月は、くらべられる記録がない" : null;
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "16px 18px 18px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>3・4の日にあったこと</div>
      {wait ? (
        <div style={{ marginTop: 6, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>{wait}</div>
      ) : (
        <>
          <div style={{ ...grid, marginTop: 8, fontSize: "0.66rem", color: TEXT_MUTED, textAlign: "right" }}>
            <span />
            <span>3・4の日</span>
            <span>1・2の日</span>
          </div>
          {g.rows.map((r) => (
            <div key={r.label} style={{ ...grid, marginTop: 9 }}>
              <span style={{ fontSize: "0.8rem", lineHeight: 1.35, color: TEXT_MAIN }}>{r.label}</span>
              <Bar n={r.good} of={g.good} main />
              <Bar n={r.other} of={g.other} />
            </div>
          ))}
          <div style={{ marginTop: 10, fontSize: "0.7rem", lineHeight: 1.5, color: TEXT_MUTED }}>家族は日記の文に出てきた日。本は漫画も入れている</div>
        </>
      )}
    </div>
  );
};
