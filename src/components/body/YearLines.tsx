// src/components/body/YearLines.tsx — からだの「年」：睡眠の点・睡眠・スマホ・調子の、1年の流れ
//
// 2026-12-27 本人「年のトレンドも欲しくなったな、その場合は棒グラフより折れ線の方がいいかな」。
// 1点が1週間の平均（domain/year.ts）。押すか横になぞるとその週の数字が出て、それを押すとその月が開く。歩数は入れていない（本人「あまり重要視してない」）。
import React, { useEffect, useMemo, useState } from "react";
import type { BodyDay } from "../../domain/body";
import { RATING_LABELS, SLEEP_TARGET_MIN, formatMinutes, judgeSleep, shiftDate } from "../../domain/body";
import { phoneAverage, phoneChartTop, type PhoneMap } from "../../domain/phone";
import type { SleepScore } from "../../domain/sleepScore";
import { WEEK_NEED, YEAR_WEEKS, monthMarks, weekMeans, weeksUpTo } from "../../domain/year";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { OK_COLOR, TEXT_MUTED } from "../uiStyles";
import { Chips, GRID, Head, Line, LinesCard, noneStyle, Readout, Scrub } from "./lines";
import { PHONE_HINT } from "./PhoneCard";

type Props = {
  today: string;
  days: BodyDay[];
  scores: Record<string, SleepScore>;
  ratings: RatingMap;
  phone: PhoneMap;
  phoneFailed: boolean;
  loading: boolean;
  /** その日が入っている月を開く */
  onOpenMonth: (date: string) => void;
  /** 1年分をまだ読んでいないとき、はじめの日を知らせる（呼び出し側が読み込み範囲を広げる） */
  onNeedFrom: (date: string) => void;
};

const meanOf = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const known = (xs: Array<number | null>): number[] => xs.filter((v): v is number => v !== null);
const md = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
const ym = (date: string): string => `${date.slice(0, 4)}年${Number(date.slice(5, 7))}月`;

const YearLines: React.FC<Props> = ({ today, days, scores, ratings, phone, phoneFailed, loading, onOpenMonth, onNeedFrom }) => {
  /** 何年前を見ているか（0が今日までの1年） */
  const [back, setBack] = useState(0);
  const [pick, setPick] = useState(YEAR_WEEKS - 1);
  const end = shiftDate(today, -back * YEAR_WEEKS * 7);
  const weeks = useMemo(() => weeksUpTo(end), [end]);
  const from = weeks[0][0];
  useEffect(() => {
    onNeedFrom(from);
    // 読み込む範囲は広がるだけなので、見ている1年が変わったときに1回知らせればよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const dates = useMemo(() => weeks.flat(), [weeks]);
  const sleepOf = (d: string): number | null => byDate.get(d)?.sleepMin ?? null;
  const score = useMemo(() => weekMeans(weeks, (d) => scores[d]?.total), [weeks, scores]);
  const sleep = useMemo(() => weekMeans(weeks, (d) => byDate.get(d)?.sleepMin), [weeks, byDate]);
  // 途中までしか届いていない日（今日など）は、少なく見えるので入れない
  const use = useMemo(() => weekMeans(weeks, (d) => phoneAverage([phone[d]])?.min), [weeks, phone]);
  const mood = useMemo(() => weekMeans(weeks, (d) => ratings[d]), [weeks, ratings]);
  const marks = useMemo(() => monthMarks(weeks), [weeks]);

  const slept = known(dates.map(sleepOf));
  const enough = slept.filter((v) => judgeSleep(v) === "enough").length;
  const used = phoneAverage(dates.map((d) => phone[d]));
  const average = meanOf(slept);

  const scoreFloor = Math.min(40, Math.floor(Math.min(...known(score), 40) / 20) * 20);
  const sleepFloor = Math.min(300, Math.floor(Math.min(...known(sleep), 300) / 60) * 60);
  const sleepTop = Math.max(480, Math.ceil(Math.max(...known(sleep), 0) / 60) * 60);
  const useTop = phoneChartTop(Math.max(...known(use), 0));

  const week = weeks[pick];
  const range = `${md(week[0])}〜${md(week[6])}`;
  const parts = [
    { label: "睡眠の点", value: score[pick] === null ? "—" : String(Math.round(score[pick])) },
    { label: "睡眠", value: sleep[pick] === null ? "—" : formatMinutes(sleep[pick]) },
    { label: "スマホ", value: use[pick] === null ? "—" : formatMinutes(use[pick]) },
    { label: "調子", value: mood[pick] === null ? "—" : `${mood[pick].toFixed(1)} / 3` },
  ];
  const points = (list: Array<number | null>): { v: number | null }[] => list.map((v) => ({ v }));
  const few = `1週間に${WEEK_NEED}日分たまると、線が出る`;
  const move = (n: 1 | -1): void => {
    setBack(Math.max(0, back - n));
    setPick(YEAR_WEEKS - 1);
  };

  return (
    <LinesCard title={`${ym(from)}〜${ym(end)}`} prev="前の1年" next="次の1年" atLatest={back === 0} onMove={move}>
      <Chips
        items={[
          { label: "平均睡眠", value: average === null ? "—" : formatMinutes(average) },
          { label: `足りた（${formatMinutes(SLEEP_TARGET_MIN)}〜）`, value: slept.length === 0 ? "—" : `${enough}日`, color: OK_COLOR },
          { label: "スマホの平均", value: used === null ? "—" : formatMinutes(used.min) },
        ]}
      />
      <div style={{ marginTop: 8, textAlign: "center", fontSize: "0.72rem", color: TEXT_MUTED }}>{loading ? "1年分を読み込み中…" : `1点が1週間の平均。睡眠の記録は${slept.length}日分`}</div>

      <Scrub count={weeks.length} at={pick} label="1年の睡眠の点・睡眠・スマホの使用時間・調子。左右で週を選ぶ" text={`${range} ${parts.map((p) => `${p.label} ${p.value === "—" ? "記録なし" : p.value}`).join("、")}`} onPick={setPick}>
        <Head title="睡眠の点" />
        {known(score).length === 0 ? (
          <div style={noneStyle}>{few}</div>
        ) : (
          <Line quiet points={points(score)} floor={scoreFloor} top={100} ticks={[scoreFloor, (scoreFloor + 100) / 2, 100]} tickText={String} plotH={72} picked={pick} />
        )}

        <div style={{ height: 10 }} />
        <Head title="睡眠" />
        {known(sleep).length === 0 ? (
          <div style={noneStyle}>{few}</div>
        ) : (
          <Line quiet points={points(sleep)} floor={sleepFloor} top={sleepTop} ticks={[sleepFloor, SLEEP_TARGET_MIN, sleepTop]} tickText={formatMinutes} target={SLEEP_TARGET_MIN} plotH={84} picked={pick} />
        )}

        <div style={{ height: 10 }} />
        <Head title="スマホの使用時間" />
        {known(use).length === 0 ? (
          <div style={noneStyle}>{phoneFailed ? "読み込めなかった。電波の良いところで開き直してみて" : Object.keys(phone).length === 0 ? PHONE_HINT : `1日分そろった日が、${few}`}</div>
        ) : (
          <Line quiet points={points(use)} floor={0} top={useTop} ticks={[0, useTop / 2, useTop]} tickText={(v) => (v === 0 ? "0" : `${v / 60}時間`)} plotH={60} picked={pick} />
        )}

        <div style={{ height: 10 }} />
        <Head title="調子" />
        {known(mood).length === 0 ? <div style={noneStyle}>{few}</div> : <Line quiet points={points(mood)} floor={1} top={3} ticks={[1, 2, 3]} tickText={(v) => RATING_LABELS[v]} plotH={44} picked={pick} />}

        <div aria-hidden="true" style={{ ...GRID, marginTop: 4, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
          <span style={{ textAlign: "right" }}>月</span>
          <div style={{ position: "relative", height: 14 }}>
            {marks.map((m) => (
              <span key={m.at} style={{ position: "absolute", left: `${((m.at + 0.5) / weeks.length) * 100}%`, transform: "translateX(-50%)" }}>
                {m.month}
              </span>
            ))}
          </div>
        </div>
      </Scrub>

      <Readout title={`${range} の平均`} open={`${Number(week[6].slice(5, 7))}月を開く`} aria={`${ym(week[6])}を開く`} onOpen={() => onOpenMonth(week[6])} parts={parts} />
    </LinesCard>
  );
};

export default YearLines;
