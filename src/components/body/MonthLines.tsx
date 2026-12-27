// src/components/body/MonthLines.tsx — からだの「月」：睡眠とスマホの使用時間の折れ線と、その日の調子
//
// 2026-12-27 本人「月の表示は棒グラフというかチャート系の折れ線で普通に出したほうがいいかも。カレンダーはパット見わからんな」。
// 前のカレンダーにあった、足りた・足りない・平均の数字、調子の記録、前の月への移動は残してある。
// 1日ぶんの幅が指より細いので、図は押すか横になぞると下にその日が出て、それを押すと「日」の画面が開く。
import React, { useMemo, useRef, useState } from "react";
import type { BodyDay } from "../../domain/body";
import { RATING_LABELS, SLEEP_TARGET_MIN, buildMonthGrid, formatDayLabel, formatMinutes, judgeSleep, lineRuns, summarizeMonth } from "../../domain/body";
import { phoneAverage, phoneChartTop, phoneUntil, type PhoneMap } from "../../domain/phone";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { cardStyle, LINE, LINE_2, OK_COLOR, SURFACE, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, WARN_COLOR } from "../uiStyles";
import { ACCENT_BODY, AXIS_W, NavButton } from "./charts";
import { PHONE_HINT } from "./PhoneCard";

const pad2 = (n: number): string => String(n).padStart(2, "0");
const localDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const GRID = { display: "grid", gridTemplateColumns: `${AXIS_W} minmax(0, 1fr)`, gap: 6 } as const;

/** strong＝大きい緑の点（7時間以上）、open＝まだ途中の日（中の抜けた点） */
type Point = { v: number | null; strong?: boolean; open?: boolean };

const Dot: React.FC<{ x: number; y: number; size: number; color: string; open?: boolean; ring?: boolean }> = ({ x, y, size, color, open, ring }) => (
  <span
    style={{
      position: "absolute",
      left: `${x}%`,
      top: y,
      width: size,
      height: size,
      margin: `${-size / 2}px 0 0 ${-size / 2}px`,
      boxSizing: "border-box",
      borderRadius: 99,
      background: open ? SURFACE : color,
      border: open ? `2px solid ${color}` : undefined,
      boxShadow: ring ? `0 0 0 2px ${SURFACE}, 0 0 0 3.5px ${TEXT_MAIN}` : undefined,
    }}
  />
);

/** 折れ線1つ。記録の無い日は線をつながない。途中の日（open）も、低く見えるのでつながない */
const Line: React.FC<{ points: Point[]; floor: number; top: number; ticks: number[]; tickText: (v: number) => string; target?: number; plotH: number; picked: number }> = ({ points, floor, top, ticks, tickText, target, plotH, picked }) => {
  const x = (i: number): number => ((i + 0.5) / points.length) * 100;
  const y = (v: number): number => (1 - Math.min(1, Math.max(0, (v - floor) / (top - floor)))) * plotH;
  const runs = lineRuns(points.map((p) => (p.open ? null : p.v))).filter((r) => r.length > 1);
  return (
    <div style={{ ...GRID, padding: "10px 0 7px" }}>
      <div style={{ position: "relative", height: plotH }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: "absolute", right: 0, top: y(t) - 7, fontSize: "0.62rem", lineHeight: "14px", color: t === target ? OK_COLOR : TEXT_MUTED, whiteSpace: "nowrap" }}>
            {tickText(t)}
          </span>
        ))}
      </div>
      <div style={{ position: "relative", height: plotH, minWidth: 0 }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: "absolute", left: 0, right: 0, top: y(t), height: 1, background: t === target ? OK_COLOR : LINE, opacity: t === target ? 0.6 : 1 }} />
        ))}
        <span style={{ position: "absolute", left: `${x(picked)}%`, top: -8, bottom: -7, width: 1, background: LINE_2 }} />
        <svg viewBox={`0 0 100 ${plotH}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
          {runs.map((r) => (
            <polyline key={r[0]} points={r.map((i) => `${x(i)},${y(points[i].v ?? 0)}`).join(" ")} fill="none" stroke={ACCENT_BODY} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {points.map((p, i) =>
          p.v === null ? null : <Dot key={i} x={x(i)} y={y(p.v)} size={p.strong || p.open ? 8 : i === picked ? 7 : 4} color={p.strong ? OK_COLOR : ACCENT_BODY} open={p.open} ring={i === picked} />,
        )}
      </div>
    </div>
  );
};

const Head: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: "0.72rem", color: TEXT_MUTED }}>
    <span style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>{title}</span>
    <span>{children}</span>
  </div>
);

const none: React.CSSProperties = { fontSize: "0.78rem", color: TEXT_MUTED, lineHeight: 1.7, padding: "8px 0 4px" };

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
  const plot = useRef<HTMLDivElement>(null);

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

  const move = (delta: number): void => {
    const d = new Date(ym.y, ym.m - 1 + delta, 1);
    const next = { y: d.getFullYear(), m: d.getMonth() + 1 };
    setYm(next);
    setPick(null);
    const first = `${next.y}-${pad2(next.m)}-01`;
    if (first < oldest) onNeedFrom(first);
  };
  const choose = (i: number): void => {
    const d = dates[Math.min(dates.length - 1, Math.max(0, i))];
    setPick(d > today ? today : d);
  };
  const point = (e: React.PointerEvent): void => {
    const box = plot.current?.getBoundingClientRect();
    if (box && box.width > 0) choose(Math.floor(((e.clientX - box.left) / box.width) * dates.length));
  };

  const chip = (label: string, value: string, color: string): React.ReactNode => (
    <div style={{ minWidth: 0, padding: "10px 2px", borderRadius: 8, background: SURFACE_2, border: `1px solid ${LINE}`, textAlign: "center" }}>
      <div style={{ fontSize: "0.64rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{label}</div>
      <div style={{ marginTop: 3, fontSize: "1.05rem", fontWeight: 600, color }}>{value}</div>
    </div>
  );

  const dayUse = phone[day];
  const daySleep = sleepByDate[day] ?? null;
  const parts = [
    { label: "睡眠", value: daySleep === null ? "—" : formatMinutes(daySleep) },
    { label: "スマホ", value: dayUse?.totalMin == null ? "—" : formatMinutes(dayUse.totalMin), sub: dayUse?.totalMin != null ? phoneUntil(dayUse) : "" },
    { label: "調子", value: RATING_LABELS[ratings[day] ?? 0] ?? "—" },
  ];
  const cols = `repeat(${dates.length}, minmax(0, 1fr))`;

  return (
    <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 12px 16px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center" }}>
        <NavButton label="‹" disabled={false} onClick={() => move(-1)} aria="前の月" />
        <div style={{ textAlign: "center", fontSize: "1rem", fontWeight: 600, color: TEXT_MAIN }}>
          {ym.y}年{ym.m}月
        </div>
        <NavButton label="›" disabled={atLatest} onClick={() => move(1)} aria="次の月" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 10 }}>
        {chip(`足りた（${formatMinutes(SLEEP_TARGET_MIN)}〜）`, `${summary.enough}日`, OK_COLOR)}
        {chip("足りない", `${summary.short}日`, WARN_COLOR)}
        {chip("平均睡眠", summary.avgSleepMin === null ? "—" : formatMinutes(summary.avgSleepMin), TEXT_MAIN)}
      </div>
      {loading && <div style={{ marginTop: 8, textAlign: "center", fontSize: "0.72rem", color: TEXT_MUTED }}>読み込み中…</div>}

      <div
        role="slider"
        tabIndex={0}
        aria-label={`${ym.m}月の睡眠とスマホの使用時間と調子。左右で日を選ぶ`}
        aria-valuemin={1}
        aria-valuemax={dates.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${formatDayLabel(day)} ${parts.map((p) => `${p.label} ${p.value === "—" ? "記録なし" : p.value}`).join("、")}`}
        onPointerDown={point}
        onPointerMove={(e) => (e.pointerType !== "mouse" || e.buttons > 0) && point(e)}
        onKeyDown={(e) => {
          const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (step === 0) return;
          e.preventDefault();
          choose(at + step);
        }}
        style={{ marginTop: 16, touchAction: "pan-y", cursor: "pointer", userSelect: "none", WebkitUserSelect: "none", WebkitTapHighlightColor: "transparent" }}
      >
        <Head title="睡眠">
          <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 99, background: OK_COLOR, marginRight: 5 }} />
          7時間以上
        </Head>
        {known.length === 0 ? (
          <div style={none}>この月は、睡眠の記録がない</div>
        ) : (
          <Line points={sleep.map((v) => ({ v, strong: judgeSleep(v) === "enough" }))} floor={floor} top={top} ticks={[floor, SLEEP_TARGET_MIN, top]} tickText={formatMinutes} target={SLEEP_TARGET_MIN} plotH={116} picked={at} />
        )}

        <div style={{ height: 12 }} />
        <Head title="スマホの使用時間">{average && `${average.days}日の平均 ${formatMinutes(average.min)}`}</Head>
        {used.length === 0 ? (
          <div style={none}>{phoneFailed ? "読み込めなかった。電波の良いところで開き直してみて" : Object.keys(phone).length === 0 ? PHONE_HINT : "この月は、届いた記録がない"}</div>
        ) : (
          <Line points={use.map((p) => ({ v: p?.totalMin ?? null, open: p !== undefined && phoneUntil(p) !== "" }))} floor={0} top={useTop} ticks={[0, useTop / 2, useTop]} tickText={(v) => (v === 0 ? "0" : `${v / 60}時間`)} plotH={72} picked={at} />
        )}

        <div style={{ ...GRID, alignItems: "end", marginTop: 12 }}>
          <span style={{ textAlign: "right", fontSize: "0.68rem", color: TEXT_MUTED }}>調子</span>
          <div ref={plot} aria-hidden="true" style={{ display: "grid", gridTemplateColumns: cols, alignItems: "end", height: 21 }}>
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
      </div>

      <button
        type="button"
        onClick={() => onOpenDay(day)}
        aria-label={`${formatDayLabel(day)}を開く`}
        style={{ display: "block", width: "100%", marginTop: 12, padding: "10px 12px", textAlign: "left", borderRadius: 8, background: SURFACE_2, border: `1px solid ${LINE_2}`, color: TEXT_MAIN, fontFamily: "inherit" }}
      >
        <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.86rem", fontWeight: 600 }}>
          <span>{formatDayLabel(day)}</span>
          <span style={{ fontSize: "0.72rem", fontWeight: 400, color: TEXT_SUB, whiteSpace: "nowrap" }}>この日を開く ›</span>
        </span>
        <span style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 7 }}>
          {parts.map((p) => (
            <span key={p.label} style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: "0.66rem", color: TEXT_MUTED }}>{p.label}</span>
              <span style={{ display: "block", fontSize: "0.98rem", marginTop: 1 }}>{p.value}</span>
              {p.sub && <span style={{ display: "block", fontSize: "0.62rem", color: TEXT_MUTED, marginTop: 1 }}>{p.sub}</span>}
            </span>
          ))}
        </span>
      </button>

      <div style={{ marginTop: 12, fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
        調子の記録：{RATING_LABELS[3]} {summary.ratingCounts[3]}日 ／ {RATING_LABELS[2]} {summary.ratingCounts[2]}日 ／ {RATING_LABELS[1]} {summary.ratingCounts[1]}日
        {summary.none > 0 && <div>睡眠の記録なし {summary.none}日</div>}
      </div>
    </div>
  );
};

export default MonthLines;
