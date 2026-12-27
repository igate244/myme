// src/components/body/MonthLines.tsx — からだの「月」：睡眠とスマホの使用時間の折れ線と、その日の調子
//
// 2026-12-27 本人「月の表示は棒グラフというかチャート系の折れ線で普通に出したほうがいいかも。カレンダーはパット見わからんな」。
// 前のカレンダーにあった、足りた・足りない・平均の数字、調子の記録、前の月への移動は残してある。
// 1日ぶんの幅が指より細いので、図は押すか横になぞると下にその日が出て、それを押すと「日」の画面が開く。
import React, { useMemo, useState } from "react";
import type { BodyDay } from "../../domain/body";
import { RATING_LABELS, SLEEP_TARGET_MIN, buildMonthGrid, formatDayLabel, formatMinutes, judgeSleep, summarizeMonth } from "../../domain/body";
import { phoneAverage, phoneChartTop, phoneUntil, type PhoneMap } from "../../domain/phone";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { LINE_2, OK_COLOR, TEXT_MAIN, TEXT_MUTED, WARN_COLOR } from "../uiStyles";
import { ACCENT_BODY } from "./charts";
import { Chips, GRID, Head, Line, LinesCard, noneStyle, Readout, Scrub } from "./lines";
import { PHONE_HINT } from "./PhoneCard";

const pad2 = (n: number): string => String(n).padStart(2, "0");
const localDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

type Props = {
  days: BodyDay[];
  ratings: RatingMap;
  phone: PhoneMap;
  phoneFailed: boolean;
  /** 開いている日 */
  selected: string;
  loading: boolean;
  onOpenDay: (date: string) => void;
  /** まだ読み込んでいない昔の月を見たとき、その月の1日を知らせる（呼び出し側が読み込み範囲を広げる） */
  onNeedFrom: (date: string) => void;
};

const MonthLines: React.FC<Props> = ({ days, ratings, phone, phoneFailed, selected, loading, onOpenDay, onNeedFrom }) => {
  const today = localDate(new Date());
  const [ym, setYm] = useState<{ y: number; m: number }>(() => {
    const [y, m] = selected.split("-").map(Number);
    return { y, m };
  });
  const [pick, setPick] = useState<string | null>(selected);

  const sleepByDate = useMemo(() => Object.fromEntries(days.map((d) => [d.date, d.sleepMin])) as Record<string, number | null>, [days]);
  const oldest = days.length > 0 ? days[days.length - 1].date : today;
  const weeks = useMemo(() => buildMonthGrid(ym.y, ym.m), [ym]);
  const dates = useMemo(() => weeks.flat().flatMap((c) => (c.date ? [c.date] : [])), [weeks]);
  const summary = useMemo(() => summarizeMonth(weeks, (d) => sleepByDate[d] ?? null, (d) => ratings[d] ?? null, today), [weeks, sleepByDate, ratings, today]);

  const sleep = dates.map((d) => (d > today ? null : (sleepByDate[d] ?? null)));
  const known = sleep.filter((v): v is number => v !== null);
  const floor = Math.min(300, Math.floor(Math.min(300, ...known) / 60) * 60);
  const top = Math.max(540, Math.ceil(Math.max(0, ...known) / 60) * 60);
  const use = dates.map((d) => (d > today ? undefined : phone[d]));
  const used = use.flatMap((p) => (p && p.totalMin !== null ? [p.totalMin] : []));
  const useTop = phoneChartTop(Math.max(0, ...used));
  const average = phoneAverage(use);

  const [ty, tm] = today.split("-").map(Number);
  const atLatest = ym.y === ty && ym.m === tm;
  /** 下に出す日。選んだ日がこの月に無ければ、記録のあるいちばん新しい日 */
  const last = dates.filter((d, i) => sleep[i] !== null || use[i] || ratings[d]).at(-1) ?? (atLatest ? today : dates[dates.length - 1]);
  const day = pick !== null && dates.includes(pick) && pick <= today ? pick : last;
  const at = dates.indexOf(day);

  const move = (delta: 1 | -1): void => {
    const d = new Date(ym.y, ym.m - 1 + delta, 1);
    const next = { y: d.getFullYear(), m: d.getMonth() + 1 };
    setYm(next);
    setPick(null);
    const first = `${next.y}-${pad2(next.m)}-01`;
    if (first < oldest) onNeedFrom(first);
  };
  const choose = (i: number): void => setPick(dates[i] > today ? today : dates[i]);

  const dayUse = phone[day];
  const daySleep = sleepByDate[day] ?? null;
  const parts = [
    { label: "睡眠", value: daySleep === null ? "—" : formatMinutes(daySleep) },
    { label: "スマホ", value: dayUse?.totalMin == null ? "—" : formatMinutes(dayUse.totalMin), sub: dayUse?.totalMin != null ? phoneUntil(dayUse) : "" },
    { label: "調子", value: RATING_LABELS[ratings[day] ?? 0] ?? "—" },
  ];
  const cols = `repeat(${dates.length}, minmax(0, 1fr))`;

  return (
    <LinesCard title={`${ym.y}年${ym.m}月`} prev="前の月" next="次の月" atLatest={atLatest} onMove={move}>
      <Chips
        items={[
          { label: `足りた（${formatMinutes(SLEEP_TARGET_MIN)}〜）`, value: `${summary.enough}日`, color: OK_COLOR },
          { label: "足りない", value: `${summary.short}日`, color: WARN_COLOR },
          { label: "平均睡眠", value: summary.avgSleepMin === null ? "—" : formatMinutes(summary.avgSleepMin) },
        ]}
      />
      {loading && <div style={{ marginTop: 8, textAlign: "center", fontSize: "0.72rem", color: TEXT_MUTED }}>読み込み中…</div>}

      <Scrub
        count={dates.length}
        at={at}
        label={`${ym.m}月の睡眠とスマホの使用時間と調子。左右で日を選ぶ`}
        text={`${formatDayLabel(day)} ${parts.map((p) => `${p.label} ${p.value === "—" ? "記録なし" : p.value}`).join("、")}`}
        onPick={choose}
      >
        <Head title="睡眠">
          <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 99, background: OK_COLOR, marginRight: 5 }} />
          7時間以上
        </Head>
        {known.length === 0 ? (
          <div style={noneStyle}>この月は、睡眠の記録がない</div>
        ) : (
          <Line points={sleep.map((v) => ({ v, strong: judgeSleep(v) === "enough" }))} floor={floor} top={top} ticks={[floor, SLEEP_TARGET_MIN, top]} tickText={formatMinutes} target={SLEEP_TARGET_MIN} plotH={116} picked={at} />
        )}

        <div style={{ height: 12 }} />
        <Head title="スマホの使用時間">{average && `${average.days}日の平均 ${formatMinutes(average.min)}`}</Head>
        {used.length === 0 ? (
          <div style={noneStyle}>{phoneFailed ? "読み込めなかった。電波の良いところで開き直してみて" : Object.keys(phone).length === 0 ? PHONE_HINT : "この月は、届いた記録がない"}</div>
        ) : (
          <Line points={use.map((p) => ({ v: p?.totalMin ?? null, open: p !== undefined && phoneUntil(p) !== "" }))} floor={0} top={useTop} ticks={[0, useTop / 2, useTop]} tickText={(v) => (v === 0 ? "0" : `${v / 60}時間`)} plotH={72} picked={at} />
        )}

        <div style={{ ...GRID, alignItems: "end", marginTop: 12 }}>
          <span style={{ textAlign: "right", fontSize: "0.68rem", color: TEXT_MUTED }}>調子</span>
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: cols, alignItems: "end", height: 21 }}>
            {dates.map((d) => {
              const r = d > today ? null : (ratings[d] ?? null);
              return <span key={d} style={{ justifySelf: "center", width: "62%", maxWidth: 8, height: r === null ? 2 : r * 7, borderRadius: 1, background: r === null ? LINE_2 : ACCENT_BODY, opacity: d === day || r === null ? 1 : 0.7 }} />;
            })}
          </div>
        </div>
        <div aria-hidden="true" style={{ ...GRID, marginTop: 6, fontSize: "0.64rem", lineHeight: 1.2, color: TEXT_MUTED }}>
          <span style={{ textAlign: "right" }}>日</span>
          <div style={{ position: "relative", height: 14 }}>
            {[1, 5, 10, 15, 20, 25, 30].filter((n) => n <= dates.length && Math.abs(n - at - 1) > 1).map((n) => (
              <span key={n} style={{ position: "absolute", left: `${((n - 0.5) / dates.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap" }}>
                {n}
              </span>
            ))}
            <span style={{ position: "absolute", left: `${((at + 0.5) / dates.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", color: TEXT_MAIN, fontWeight: 700 }}>{at + 1}</span>
          </div>
        </div>
      </Scrub>

      <Readout title={formatDayLabel(day)} open="この日を開く" aria={`${formatDayLabel(day)}を開く`} onOpen={() => onOpenDay(day)} parts={parts} />

      <div style={{ marginTop: 12, fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
        調子の記録：{RATING_LABELS[3]} {summary.ratingCounts[3]}日 ／ {RATING_LABELS[2]} {summary.ratingCounts[2]}日 ／ {RATING_LABELS[1]} {summary.ratingCounts[1]}日
        {summary.none > 0 && <div>睡眠の記録なし {summary.none}日</div>}
      </div>
    </LinesCard>
  );
};

export default MonthLines;
