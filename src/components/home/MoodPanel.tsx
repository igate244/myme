// src/components/home/MoodPanel.tsx — ホームの、その日のからだ：調子・睡眠の点・歩数（届いていればスマホの使用時間も）を1列に
//
// 調子は1回押すと付き、同じものをもう一度押すと消える（日記・からだの画面と同じ記録）。数字を押すと、からだのそのページ。
// 横に払うか ‹ › で前の日も見て付けられる（本人の希望）。どの日に付けているかを間違えないよう、上に日付を出し、今日でない間は色を変えて「今日へ」を出す。
// ホームを離れる・5分より長く裏に置く・日をまたぐと、今日に戻る（前の日のまま押して、違う日に付けないように）。
// まだ届いていない記録は「–」だけ（催促しない）。バンドの記録もスマホの記録も無ければ、調子だけを大きく出す。
import React, { useEffect, useState } from "react";
import { RATING_LABELS, formatDayLabel, shiftDate } from "../../domain/body";
import type { PhoneMap } from "../../domain/phone";
import { slideIn, useSwipeDays } from "../../hooks/useSwipeDays";
import { useToday } from "../../hooks/useToday";
import type { BodyStart } from "../../navigation";
import { BODY_SHOW_DAYS, type BodyView, useRatings } from "../hibi/BodyRow";
import { ACCENT, LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { homeCard, Icon } from "./parts";

const MOUTH: Record<number, string> = { 1: "M8.5 16.5c1.8-2 5.2-2 7 0", 2: "M8.8 15.5h6.4", 3: "M8 14.2c1.8 2.9 6.2 2.9 8 0" };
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
  const steps = day?.steps ?? null;
  const used = phone[date]?.totalMin ?? null;
  // スマホの枠は、この1週間に届いているときだけ
  const hasPhone = Object.keys(phone).some((d) => d > shiftDate(today, -7));
  const cells: Array<{ what: BodyStart["what"]; name: string; value: string | null; unit?: string; note: string }> = [
    ...(data.body.length > 0
      ? [
          { what: "sleep" as const, name: "睡眠", value: total !== null ? String(total) : min === null ? null : hm(min), unit: total !== null ? "点" : undefined, note: total !== null && min ? `睡眠 ${hm(min)}` : "睡眠" },
          { what: "steps" as const, name: "歩数", value: steps === null ? null : steps.toLocaleString("ja-JP"), note: "歩" },
        ]
      : []),
    ...(hasPhone ? [{ what: "phone" as const, name: "スマホの使用時間", value: used === null ? null : hm(used), note: "スマホ" }] : []),
  ];
  const alone = cells.length === 0;
  const face = cells.length > 2 ? "2.8rem" : "3.05rem"; // 「いまいち」が入る幅
  return (
    <section role="group" aria-label={past ? `${formatDayLabel(date)}の調子` : "今日の調子"} {...swipe} style={{ ...homeCard, padding: "0 8px 9px", touchAction: "pan-y", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", margin: "0 -8px" }}>
        <Arrow label="前の日の調子" mark="‹" disabled={date <= oldest} onClick={() => move(-1)} />
        <div aria-live="polite" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: past ? "0.86rem" : "0.78rem", fontWeight: past ? 700 : 400, color: past ? ACCENT : TEXT_MUTED }}>{past ? formatDayLabel(date) : alone ? "今日の調子" : "今日の調子とからだ"}</span>
          {past && (
            <button type="button" onClick={() => { setSlide(1); setPicked(null); }} style={{ background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 99, padding: "4px 11px", fontSize: "0.74rem", color: TEXT_SUB }}>
              今日へ
            </button>
          )}
        </div>
        <Arrow label="次の日の調子" mark="›" disabled={!past} onClick={() => move(1)} />
      </div>
      <div key={date} style={{ display: "flex", alignItems: "stretch", animation: slideIn(slide) }}>
        <div style={{ flex: alone ? 1 : undefined, flexShrink: 0, width: alone ? undefined : `calc(${face} * 3)`, display: "flex", gap: alone ? 8 : 0 }}>
          {[1, 2, 3].map((n) => {
            const on = ratings[date] === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={on}
                aria-label={`調子：${RATING_LABELS[n]}`}
                onClick={() => changeRating(date, on ? null : n)}
                style={{ flex: 1, minWidth: 0, height: 54, padding: 0, border: "none", borderRadius: 14, background: on ? ACCENT : "transparent", color: on ? "#1a160f" : TEXT_SUB, fontSize: "0.68rem", fontWeight: on ? 800 : 500, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, whiteSpace: "nowrap" }}
              >
                <Icon color={on ? "#1a160f" : TEXT_SUB} size={25}>
                  <circle cx="12" cy="12" r="9.2" />
                  <path d={`M9 9.6v.8M15 9.6v.8${MOUTH[n]}`} />
                </Icon>
                {RATING_LABELS[n]}
              </button>
            );
          })}
        </div>
        {cells.map((c, i) => (
          <button
            key={c.what}
            type="button"
            disabled={c.value === null}
            aria-label={`${c.name}：${c.value === null ? "まだ届いていない" : `${c.value}${c.unit ?? ""}${c.note.startsWith("睡眠 ") ? `、${c.note}` : ""}`}`}
            onClick={() => onOpen(date, c.what)}
            style={{ flex: 1, minWidth: 0, height: 54, padding: 0, marginLeft: i === 0 ? 7 : 0, background: "transparent", border: "none", borderLeft: `1px solid ${LINE}`, color: c.value === null ? TEXT_MUTED : TEXT_MAIN, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
          >
            <span style={{ fontSize: cells.length > 2 ? "1.08rem" : "1.25rem", lineHeight: 1.25, fontWeight: 700, letterSpacing: "-0.01em" }}>
              {c.value ?? "–"}
              {c.value !== null && c.unit && <span style={{ fontSize: "0.7rem", fontWeight: 500, color: TEXT_SUB, marginLeft: 1 }}>{c.unit}</span>}
            </span>
            <span style={{ fontSize: "0.68rem", lineHeight: 1.3, color: TEXT_MUTED }}>{c.note}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

export default MoodPanel;
