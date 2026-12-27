// src/components/home/MoodPanel.tsx — ホームのからだ：その日の調子と、睡眠・スマホの使用時間の数字と14日分の線を1枚に
//
// 前は、上に数字、下に14日分のチャート2枚で、同じ睡眠とスマホが2回出ていた（2026-12-27 に1枚へ）。
// 調子は1回押すと付き、同じものをもう一度押すと消える（日記・からだの画面と同じ記録）。数字を押すと、からだのその日。線を押すと、その日に切りかわる。
// 横に払うか ‹ › で前の日も見て付けられる（本人の希望）。どの日に付けているかを間違えないよう、上に日付を出し、今日でない間は色を変えて「今日へ」を出す。
// ホームを離れる・5分より長く裏に置く・日をまたぐと、今日に戻る（前の日のまま押して、違う日に付けないように）。
// コンディションの輪（調子・睡眠・スマホ。domain/condition.ts）は、調子を付けた日だけ点が入る。押すと、からだの内訳へ。
// 歩数は出さない（2026-12-27 本人「あまり重要視してない」）。スマホの多い少ないは、色や言葉で決めつけない。
import React, { useEffect, useMemo, useState } from "react";
import { RATING_LABELS, formatDayLabel, shiftDate } from "../../domain/body";
import { CONDITION, conditionsOf, NO_SKIP } from "../../domain/condition";
import { phoneAverage, phoneUntil, type PhoneMap } from "../../domain/phone";
import { slideIn, useSwipeDays } from "../../hooks/useSwipeDays";
import { useToday } from "../../hooks/useToday";
import type { BodyStart } from "../../navigation";
import { BODY_SHOW_DAYS, type BodyView, useRatings } from "../hibi/BodyRow";
import { ACCENT, LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { CONDITION_LOOK } from "../body/ConditionCard";
import { Ring } from "../body/ScoreRing";
import { phoneSkipQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { homeCard, Icon } from "./parts";
import Spark from "./Spark";

const MOUTH: Record<number, string> = { 1: "M8.5 16.5c1.8-2 5.2-2 7 0", 2: "M8.8 15.5h6.4", 3: "M8 14.2c1.8 2.9 6.2 2.9 8 0" };
/** 調子を付ける前の輪（どこも塗らない） */
const NO_ITEMS = (["mood", "sleep", "phone"] as const).map((key) => ({ key, label: CONDITION[key].label, max: CONDITION[key].max, got: 0 }));
const AWAY_MS = 5 * 60_000;

const Arrow: React.FC<{ label: string; mark: string; disabled: boolean; onClick: () => void }> = ({ label, mark, disabled, onClick }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} style={{ width: 48, height: 36, padding: 0, flexShrink: 0, background: "transparent", border: "none", fontSize: "1.2rem", lineHeight: 1, color: disabled ? LINE_2 : TEXT_SUB }}>
    {mark}
  </button>
);

/** 「7:10」 */
const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

const MoodPanel: React.FC<{ data: BodyView; phone: PhoneMap; onOpen: (date: string, what: BodyStart["what"]) => void }> = ({ data, phone, onOpen }) => {
  const { ratings, changeRating } = useRatings();
  const skip = useLiveOr(phoneSkipQ, NO_SKIP);
  const conditions = useMemo(() => conditionsOf(ratings, data.scores, phone, skip), [ratings, data.scores, phone, skip]);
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
  const day = data.body.find((d) => d.date === date);
  const min = day?.sleepMin || null; // 0分は、付けて寝なかった日
  const total = data.scores[date]?.total ?? null;
  const used = phone[date]?.totalMin ?? null;
  const dates = Array.from({ length: 14 }, (_, i) => shiftDate(today, i - 13));
  const totals = dates.map((d) => data.scores[d]?.total ?? null);
  const known = totals.filter((v): v is number => v !== null);
  const uses = dates.map((d) => phone[d]?.totalMin ?? null);
  const useAverage = phoneAverage(dates.map((d) => phone[d]));
  const scoreAverage = known.length === 0 ? null : known.reduce((a, b) => a + b, 0) / known.length;
  const until = phone[date] ? phoneUntil(phone[date]) : "";
  const rows: Array<{ what: BodyStart["what"]; name: string; value: string | null; unit?: string; note: string; values: Array<number | null>; average: number | null; averageText: string }> = [
    ...(data.body.length > 0
      ? [{ what: "sleep" as const, name: "睡眠", value: total !== null ? String(total) : min === null ? null : hm(min), unit: total !== null ? "点" : undefined, note: total !== null && min ? hm(min) : "", values: totals, average: scoreAverage, averageText: scoreAverage === null ? "" : `平均 ${Math.round(scoreAverage)}` }]
      : []),
    ...(uses.some((v) => v !== null) ? [{ what: "phone" as const, name: "スマホ", value: used === null ? null : hm(used), note: until ? "今のところ" : "", values: uses, average: useAverage?.min ?? null, averageText: useAverage ? `平均 ${hm(useAverage.min)}` : "" }] : []),
  ];
  const alone = rows.length === 0;
  const condition = conditions[date];
  const go = (i: number): void => {
    const next = dates[i];
    setSlide(next > date ? 1 : next < date ? -1 : 0);
    setPicked(next === today ? null : next);
  };
  return (
    <section role="group" aria-label={past ? `${formatDayLabel(date)}の調子` : "今日の調子"} {...swipe} style={{ ...homeCard, padding: "0 8px 9px", touchAction: "pan-y", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", margin: "0 -8px" }}>
        <Arrow label="前の日の調子" mark="‹" disabled={date <= oldest} onClick={() => move(-1)} />
        <div aria-live="polite" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: past ? "0.86rem" : "0.78rem", fontWeight: past ? 700 : 400, color: past ? ACCENT : TEXT_MUTED }}>{past ? formatDayLabel(date) : alone ? "今日の調子" : "今日のからだ"}</span>
          {past && (
            <button type="button" onClick={() => { setSlide(1); setPicked(null); }} style={{ background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 99, padding: "4px 11px", fontSize: "0.74rem", color: TEXT_SUB }}>
              今日へ
            </button>
          )}
        </div>
        <Arrow label="次の日の調子" mark="›" disabled={!past} onClick={() => move(1)} />
      </div>
      <div key={date} style={{ display: "flex", alignItems: "center", gap: 6, padding: "0 4px", animation: slideIn(slide) }}>
        {/* 調子を付ける前から場所を取っておく（押したとたんにボタンが動かないように） */}
        {!alone && (
          <button type="button" aria-label={`コンディション：${condition === undefined ? "調子を付けると出る" : (condition.total ?? "点なし")}`} onClick={() => onOpen(date, "condition")} style={{ flexShrink: 0, minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "0 4px 0 0", background: "transparent", border: "none" }}>
            <Ring mini={62} total={condition?.total ?? null} items={condition?.items ?? NO_ITEMS} look={CONDITION_LOOK} />
            <span style={{ fontSize: "min(0.64rem, 3vw)", lineHeight: 1.2, color: TEXT_MUTED, whiteSpace: "nowrap" }}>コンディション</span>
          </button>
        )}
        {[1, 2, 3].map((n) => {
          const on = ratings[date] === n;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              aria-label={`調子：${RATING_LABELS[n]}`}
              onClick={() => changeRating(date, on ? null : n)}
              style={{ flex: 1, minWidth: 0, height: 44, padding: 0, border: "none", borderRadius: 13, background: on ? ACCENT : alone ? "transparent" : LINE, color: on ? "#1a160f" : TEXT_SUB, fontSize: "min(0.8rem, 3.6vw)", fontWeight: on ? 800 : 500, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, whiteSpace: "nowrap" }}
            >
              {alone && (
                <Icon color={on ? "#1a160f" : TEXT_SUB} size={23}>
                  <circle cx="12" cy="12" r="9.2" />
                  <path d={`M9 9.6v.8M15 9.6v.8${MOUTH[n]}`} />
                </Icon>
              )}
              {RATING_LABELS[n]}
            </button>
          );
        })}
      </div>
      {rows.map((c, i) => (
        <div key={c.what} style={{ display: "grid", gridTemplateColumns: "6.9rem minmax(0, 1fr)", gap: 10, alignItems: "center", margin: i === 0 ? "9px 8px 0" : "0 8px", padding: "9px 0 8px", borderTop: `1px solid ${LINE}` }}>
          <button
            type="button"
            disabled={c.value === null}
            aria-label={`${c.name}：${c.value === null ? "まだ届いていない" : `${c.value}${c.unit ?? ""}`}`}
            onClick={() => onOpen(date, c.what)}
            style={{ minWidth: 0, padding: 0, background: "transparent", border: "none", textAlign: "left", color: c.value === null ? TEXT_MUTED : TEXT_MAIN, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
          >
            <span style={{ display: "block", fontSize: "0.7rem", lineHeight: 1.3, color: TEXT_MUTED }}>{c.name}{c.averageText && `　${c.averageText}`}</span>
            <span style={{ fontSize: "1.3rem", lineHeight: 1.3, fontWeight: 700, letterSpacing: "-0.01em" }}>
              {c.value ?? "–"}
              {c.value !== null && c.unit && <span style={{ fontSize: "0.7rem", fontWeight: 500, color: TEXT_SUB, marginLeft: 1 }}>{c.unit}</span>}
              {c.value !== null && c.note && <span style={{ fontSize: "0.74rem", fontWeight: 400, letterSpacing: 0, color: TEXT_SUB, marginLeft: 7 }}>{c.note}</span>}
            </span>
          </button>
          <Spark values={c.values} open={dates.map((d) => c.what === "phone" && Boolean(phone[d] && phoneUntil(phone[d])))} picked={dates.indexOf(date)} average={c.average} label={`${c.name}の14日分の線。押すとその日`} onPick={go} />
        </div>
      ))}
    </section>
  );
};

export default MoodPanel;
