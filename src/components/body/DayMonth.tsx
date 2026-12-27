// src/components/body/DayMonth.tsx — からだの「推移」の月：満足度（自分で付けた1〜5）とコンディション（計算の点）を1つのグラフに重ねる
//
// 2026-12-27 本人「一日の満足度とコンディションは重ねられる？」。左の1〜5と右の20〜100を同じ高さにそろえる。
// 下の「満足度が4以上の日にあったこと」は、日数を並べるだけ（因果は言わない）。
import React, { useMemo } from "react";
import { lineRuns } from "../../domain/body";
import type { Condition } from "../../domain/condition";
import { familyDates, familyWords, GOOD_EACH, GOOD_FROM, GOOD_NEED, goodDays, readDates, todoDates, type DayRatings } from "../../domain/dayRating";
import { diaryQ, familyMembersQ, peopleQ, readingLogQ, todosQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { ACCENT, cardStyle, LINE, LINE_2, OK_COLOR, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { noneStyle, Readout, Scrub } from "./lines";

const PLOT_H = 156;
/** 左に満足度、右にコンディションの目盛り */
const COLS = { display: "grid", gridTemplateColumns: "0.9rem minmax(0, 1fr) 1.7rem", gap: 8 } as const;

/** 色が見分けにくくても分かるように、満足度は丸、コンディションはひし形。open＝途中までの分（中の抜けた印） */
const Mark: React.FC<{ kind: "day" | "condition"; size: number; open?: boolean; style?: React.CSSProperties }> = ({ kind, size, open, style }) => {
  const color = kind === "day" ? ACCENT : OK_COLOR;
  return <span aria-hidden style={{ width: size, height: size, boxSizing: "border-box", flexShrink: 0, borderRadius: kind === "day" ? 99 : 1, transform: kind === "day" ? undefined : "rotate(45deg)", background: open ? SURFACE : color, border: open ? `2px solid ${color}` : undefined, ...style }} />;
};

export const DayChart: React.FC<{ dates: string[]; at: number; ratings: DayRatings; conditions: Record<string, Condition>; label: string; dayText: string; onPick: (i: number) => void; onOpen: () => void }> = ({ dates, at, ratings, conditions, label, dayText, onPick, onOpen }) => {
  const day = dates.map((d) => ratings[d] ?? null);
  const cond = dates.map((d) => conditions[d]?.total ?? null);
  const known = cond.filter((v): v is number => v !== null);
  const [mine, now] = [day[at], cond[at]];
  if (known.length === 0 && day.every((v) => v === null)) return <div style={{ ...noneStyle, textAlign: "center", padding: "16px 0 6px" }}>この月は、満足度もコンディションも記録がない</div>;
  // 満足度1とコンディション20が同じ高さ。20より低い日があるときだけ、下に広げる
  const floor = Math.min(...known, 20) < 20 ? 0 : 1;
  const x = (i: number): number => ((i + 0.5) / dates.length) * 100;
  const y = (v: number): number => (1 - (v - floor) / (5 - floor)) * PLOT_H;
  const lines = [
    { kind: "condition" as const, color: OK_COLOR, values: cond.map((v) => (v === null ? null : v / 20)) },
    { kind: "day" as const, color: ACCENT, values: day },
  ];
  const scale = (side: "left" | "right"): React.ReactNode => (
    <div aria-hidden style={{ position: "relative", height: PLOT_H, fontSize: "0.66rem", lineHeight: "14px", color: side === "left" ? ACCENT : OK_COLOR }}>
      {[1, 2, 3, 4, 5].map((v) => (
        <span key={v} style={{ position: "absolute", [side === "left" ? "right" : "left"]: 0, top: y(v) - 7 }}>{side === "left" ? v : v * 20}</span>
      ))}
    </div>
  );
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 20px", marginTop: 8, fontSize: "0.76rem", color: TEXT_SUB }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><Mark kind="day" size={9} />満足度（左）</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><Mark kind="condition" size={8} />コンディション（右）</span>
      </div>
      <Scrub count={dates.length} at={at} columns={COLS} label={label} text={`${dayText} 満足度 ${mine ?? "記録なし"}、コンディション ${now ?? "記録なし"}`} onPick={onPick}>
        <div style={{ ...COLS, padding: "6px 0 10px" }}>
          {scale("left")}
          <div style={{ position: "relative", height: PLOT_H, minWidth: 0 }}>
            {[1, 2, 3, 4, 5].map((v) => (
              <span key={v} style={{ position: "absolute", left: 0, right: 0, top: y(v), height: 1, background: LINE }} />
            ))}
            <span style={{ position: "absolute", left: `${x(at)}%`, top: -4, bottom: -8, width: 1, background: LINE_2 }} />
            <svg viewBox={`0 0 100 ${PLOT_H}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
              {lines.map((l) =>
                lineRuns(l.values).filter((r) => r.length > 1).map((r) => (
                  <polyline key={`${l.kind}${r[0]}`} points={r.map((i) => `${x(i)},${y(l.values[i] as number)}`).join(" ")} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                )),
              )}
            </svg>
            {lines.map((l) =>
              l.values.map((v, i) => {
                if (v === null) return null;
                const open = l.kind === "condition" && conditions[dates[i]].open;
                const size = (l.kind === "day" ? 6 : 5) + (i === at ? 4 : 0) + (open ? 2 : 0);
                return <Mark key={`${l.kind}${i}`} kind={l.kind} size={size} open={open} style={{ position: "absolute", left: `${x(i)}%`, top: y(v), margin: `${-size / 2}px 0 0 ${-size / 2}px`, boxShadow: `0 0 0 1.5px ${SURFACE}` }} />;
              }),
            )}
          </div>
          {scale("right")}
        </div>
        <div aria-hidden style={{ ...COLS, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
          <span />
          <div style={{ position: "relative", height: 14 }}>
            {[1, 5, 10, 15, 20, 25, 30, at + 1].filter((n, k, all) => n <= dates.length && (k === all.length - 1 || Math.abs(n - at - 1) > 1)).map((n) => (
              <span key={n} style={{ position: "absolute", left: `${x(n - 1)}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", ...(n === at + 1 ? { color: TEXT_MAIN, fontWeight: 700 } : {}) }}>{n}</span>
            ))}
          </div>
          <span />
        </div>
      </Scrub>
      <Readout
        title={dayText}
        open="この日を開く"
        aria={`${dayText}の満足度とコンディション。この日を開く`}
        onOpen={onOpen}
        parts={[
          { label: "満足度", value: mine === null ? "—" : String(mine), color: ACCENT },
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

/** その月に満足度を付けた日を、4以上とほかに分けて、あったことの日数をならべる */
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
  const wait = g.rated < GOOD_NEED ? `満足度が${GOOD_NEED}日分たまると出る（この月は${g.rated}日）` : !g.ready ? `${GOOD_FROM}以上の日と、ほかの日が${GOOD_EACH}日ずつたまると出る（いま ${g.good}日と${g.other}日）` : g.rows.length === 0 ? "この月は、くらべられる記録がない" : null;
  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 16px" }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>満足度が{GOOD_FROM}以上の日にあったこと</div>
      {wait ? (
        <div style={{ marginTop: 6, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>{wait}</div>
      ) : (
        <>
          <div style={{ ...grid, marginTop: 8, fontSize: "0.66rem", color: TEXT_MUTED, textAlign: "right" }}>
            <span />
            <span>{GOOD_FROM}以上の日</span>
            <span>ほかの日</span>
          </div>
          {g.rows.map((r) => (
            <div key={r.label} style={{ ...grid, marginTop: 9 }}>
              <span style={{ fontSize: "0.8rem", lineHeight: 1.35, color: TEXT_MAIN }}>{r.label}</span>
              <Bar n={r.good} of={g.good} main />
              <Bar n={r.other} of={g.other} />
            </div>
          ))}
          {g.rows.some((r) => r.label.startsWith("家族")) && <div style={{ marginTop: 10, fontSize: "0.7rem", lineHeight: 1.5, color: TEXT_MUTED }}>家族は、日記の文に出てきた日を数えている</div>}
        </>
      )}
    </div>
  );
};
