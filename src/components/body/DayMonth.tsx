// src/components/body/DayMonth.tsx — からだの「推移」の月：今日の一日（自分で付けた1〜4）とコンディション（計算の点）を1つのグラフに重ねる
//
// 2026-12-27 本人「一日の満足度とコンディションは重ねられる？」→ 同じ日の夜「重ねるのは見にくい」。「薄い棒グラフ4段階と折れ線ならごっちゃにならないんじゃない？」→ 棒は後ろ、線は前。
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

const PLOT_H = 148;
/** 左に一日、右にコンディションの目盛り */
const COLS = { display: "grid", gridTemplateColumns: "0.8rem minmax(0, 1fr) 1.5rem", gap: 8 } as const;
/** 棒は全部同じ、後ろに下がって見える薄さ。段階は高さだけで見せる（本人「棒のグラデーションなくていいかな、見たらわかるし」） */
const FAINT = 0.2;

type ChartProps = { dates: string[]; at: number; ratings: DayRatings; conditions: Record<string, Condition>; label: string; dayText: string; onPick: (i: number) => void; onOpen: () => void };

/** 後ろにうすい棒（一日の1〜4）、前に1本の線（コンディション）。棒の4と点の100が同じ高さ */
const Chart: React.FC<ChartProps> = ({ dates, at, ratings, conditions, label, dayText, onPick }) => {
  const day = dates.map((d) => ratings[d] ?? null);
  const cond = dates.map((d) => conditions[d]?.total ?? null);
  const open = dates.map((d) => conditions[d]?.open ?? false);
  const x = (i: number): number => ((i + 0.5) / dates.length) * 100;
  const y = (v: number): number => (1 - v / 100) * PLOT_H;
  const runs = lineRuns(cond.map((v, i) => (open[i] ? null : v))).filter((r) => r.length > 1);
  const inLine = new Set(runs.flat());
  const scale = (side: "left" | "right"): React.ReactNode => (
    <div aria-hidden style={{ position: "relative", height: PLOT_H, fontSize: "0.62rem", lineHeight: "12px", color: side === "left" ? ACCENT : OK_COLOR, opacity: 0.75, fontVariantNumeric: "tabular-nums" }}>
      {[1, 2, 3, 4].map((v) => <span key={v} style={{ position: "absolute", [side === "left" ? "right" : "left"]: 0, top: y(v * 25) - 6 }}>{side === "left" ? v : v * 25}</span>)}
    </div>
  );
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px", marginTop: 8, fontSize: "0.74rem", color: TEXT_SUB }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span aria-hidden style={{ width: 8, height: 12, borderRadius: 3, background: ACCENT, opacity: 0.4 }} />一日</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><span aria-hidden style={{ width: 16, height: 2.5, borderRadius: 9, background: OK_COLOR }} />コンディション</span>
      </div>
      <Scrub count={dates.length} at={at} columns={COLS} label={label} text={`${dayText} 一日 ${day[at] ?? "記録なし"}、コンディション ${cond[at] ?? "記録なし"}`} onPick={onPick}>
        <div style={{ ...COLS, padding: "10px 0 10px" }}>
          {scale("left")}
          <div style={{ position: "relative", height: PLOT_H, minWidth: 0 }}>
            <span aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 1, background: LINE }} />
            {day.map((v, i) => v !== null && (
              <span key={i} aria-hidden style={{ position: "absolute", left: `${x(i)}%`, bottom: 0, width: `${72 / dates.length}%`, height: `${v * 25}%`, transform: "translateX(-50%)", borderRadius: "4px 4px 0 0", background: ACCENT, opacity: i === at ? 0.62 : FAINT }} />
            ))}
            <span aria-hidden style={{ position: "absolute", left: `${x(at)}%`, top: -6, bottom: 0, width: 1, background: LINE_2 }} />
            <Curve runs={runs.map((r) => r.map((i) => [x(i), y(cond[i] as number)] as const))} height={PLOT_H} color={OK_COLOR} width={2.2} plain />
            {cond.map((v, i) => {
              if (v === null || (i !== at && !open[i] && inLine.has(i))) return null;
              const size = i === at || open[i] ? 10 : 5;
              return <span key={i} aria-hidden style={{ position: "absolute", left: `${x(i)}%`, top: y(v), width: size, height: size, margin: `${-size / 2}px 0 0 ${-size / 2}px`, boxSizing: "border-box", borderRadius: 99, background: open[i] ? SOLID : OK_COLOR, border: open[i] ? `2px solid ${OK_COLOR}` : undefined, boxShadow: i === at ? `0 0 0 2px ${SOLID}, 0 0 0 5px ${OK_COLOR}33` : undefined }} />;
            })}
          </div>
          {scale("right")}
        </div>
        <div aria-hidden style={{ ...COLS, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
          <span />
          <div style={{ position: "relative", height: 14 }}>
            {[1, 5, 10, 15, 20, 25, 30, at + 1].filter((n, k, all) => n <= dates.length && (k === all.length - 1 || Math.abs(n - at - 1) > 2)).map((n) => (
              <span key={n} style={{ position: "absolute", left: `${x(n - 1)}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", ...(n === at + 1 ? { color: TEXT_MAIN, fontWeight: 700 } : {}) }}>{n}</span>
            ))}
          </div>
          <span />
        </div>
      </Scrub>
    </>
  );
};

export const DayChart: React.FC<ChartProps> = (props) => {
  const { dates, at, ratings, conditions, dayText, onOpen } = props;
  const [mine, now] = [ratings[dates[at]] ?? null, conditions[dates[at]]?.total ?? null];
  if (dates.every((d) => ratings[d] === undefined && (conditions[d]?.total ?? null) === null)) return <div style={{ ...noneStyle, textAlign: "center", padding: "16px 0 6px" }}>この月は、今日の一日もコンディションも記録がない</div>;
  return (
    <>
      <Chart {...props} />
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
