// src/components/home/MoodPanel.tsx — ホームのからだ：コンディションの輪と、睡眠・スマホの小さい輪。その下で、体調（良・並・悪）と一日（1〜4）を押す
//
// 前は「今日の一日」が別のカードだった。日記と同じ1行（hibi/DayRow）にして、輪と同じ日のものとしてここに入れた（2026-12-27 本人が絵を見て「小さい輪で公開」）。前の日の分は ‹ で戻って押す。
// 点はコンディションの1つだけで、体調を付けた日だけ出る。睡眠は時間で出す（本人「からだの点とコンディションの点が分からん」）。輪を押すと、からだのその日。
// 横に払うか ‹ › で前の日も見られる。今日でない間は色を変えて「今日へ」を出す。ホームを離れる・5分より長く裏に置く・日をまたぐと、今日に戻る。
// 歩数は出さない（2026-12-27 本人「あまり重要視してない」）。
import React, { useEffect, useMemo, useState } from "react";
import { formatDayLabel, shiftDate } from "../../domain/body";
import { CONDITION, conditionsOf, NO_SKIP } from "../../domain/condition";
import { phoneAverage, phoneUntil, type PhoneMap } from "../../domain/phone";
import { slideIn, useSwipeDays } from "../../hooks/useSwipeDays";
import { useToday } from "../../hooks/useToday";
import type { BodyStart } from "../../navigation";
import { BODY_SHOW_DAYS, useRatings, type BodyView } from "../../hooks/useBodyDays";
import { ACCENT, LINE, LINE_2, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { CONDITION_LOOK } from "../body/ConditionCard";
import { Ring } from "../body/ScoreRing";
import { phoneSkipQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { homeCard } from "./parts";
import DayRow from "../hibi/DayRow";
import { BIG_RING, SideRings, type SideItem } from "./SideRings";

/** 体調を付けていない日の輪（どこも塗らない） */
const NO_ITEMS = (["mood", "sleep", "phone"] as const).map((key) => ({ key, label: CONDITION[key].label, max: CONDITION[key].max, got: 0 }));
const AWAY_MS = 5 * 60_000;

const Arrow: React.FC<{ label: string; mark: string; disabled: boolean; onClick: () => void }> = ({ label, mark, disabled, onClick }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} style={{ width: 48, height: 36, padding: 0, flexShrink: 0, background: "transparent", border: "none", fontSize: "1.2rem", lineHeight: 1, color: disabled ? LINE_2 : TEXT_SUB }}>
    {mark}
  </button>
);

const MoodPanel: React.FC<{ data: BodyView; phone: PhoneMap; onOpen: (date: string, what: BodyStart["what"]) => void }> = ({ data, phone, onOpen }) => {
  const moods = useRatings();
  const { ratings } = moods;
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
  const used = phone[date]?.totalMin ?? null;
  const dates = Array.from({ length: 14 }, (_, i) => shiftDate(today, i - 13));
  const sleeps = dates.map((d) => data.body.find((b) => b.date === d)?.sleepMin || null);
  const known = sleeps.filter((v): v is number => v !== null);
  const uses = dates.map((d) => phone[d]?.totalMin ?? null);
  const useAverage = phoneAverage(dates.map((d) => phone[d]));
  const sleepAverage = known.length === 0 ? null : known.reduce((a, b) => a + b, 0) / known.length;
  const items: SideItem[] = [
    ...(data.body.length > 0 ? [{ key: "sleep" as const, name: "睡眠", color: CONDITION_LOOK.sleep.color, min, average: sleepAverage, open: false, onOpen: () => onOpen(date, "sleep") }] : []),
    ...(uses.some((v) => v !== null) ? [{ key: "phone" as const, name: "スマホ", color: CONDITION_LOOK.phone.color, min: used, average: useAverage?.min ?? null, open: phone[date] !== undefined && phoneUntil(phone[date]) !== "", onOpen: () => onOpen(date, "phone") }] : []),
  ];
  const condition = conditions[date];
  return (
    <section role="group" aria-label={past ? `${formatDayLabel(date)}のからだ` : "今日のからだ"} {...swipe} style={{ ...homeCard, padding: "0 8px 8px", touchAction: "pan-y", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", margin: "0 -8px" }}>
        <Arrow label="前の日のからだ" mark="‹" disabled={date <= oldest} onClick={() => move(-1)} />
        <div aria-live="polite" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, whiteSpace: "nowrap" }}>
          <span style={{ fontSize: past ? "0.86rem" : "0.78rem", fontWeight: past ? 700 : 400, color: past ? ACCENT : TEXT_MUTED }}>{past ? formatDayLabel(date) : "今日のからだ"}</span>
          {past && (
            <button type="button" onClick={() => { setSlide(1); setPicked(null); }} style={{ background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 99, padding: "4px 11px", fontSize: "0.74rem", color: TEXT_SUB }}>
              今日へ
            </button>
          )}
        </div>
        <Arrow label="次の日のからだ" mark="›" disabled={!past} onClick={() => move(1)} />
      </div>
      <div key={date} style={{ animation: slideIn(slide) }}>
        {/* バンドもスマホの記録もまだ無い間は、押すところだけ */}
        {items.length > 0 && (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 4, maxWidth: items.length === 1 ? 250 : undefined, margin: "0 auto 14px", padding: "2px 4px 0" }}>
            <button type="button" aria-label={`コンディション：${condition === undefined ? "体調を付けると出る" : (condition.total ?? "点なし")}`} onClick={() => onOpen(date, "condition")} style={{ flex: "1.25 1 0", minWidth: 72, display: "flex", flexDirection: "column", alignItems: "center", padding: 0, background: "transparent", border: "none" }}>
              <Ring mini={BIG_RING} total={condition?.total ?? null} items={condition?.items ?? NO_ITEMS} look={CONDITION_LOOK} />
              <span style={{ marginTop: 6, fontSize: "min(0.74rem, 3.4vw)", lineHeight: 1.2, color: TEXT_SUB, whiteSpace: "nowrap" }}>コンディション</span>
            </button>
            <SideRings items={items} />
          </div>
        )}
        <DayRow date={date} moods={moods} style={{ margin: "0 8px", ...(items.length > 0 ? { paddingTop: 12, borderTop: `1px solid ${LINE}` } : {}) }} />
      </div>
    </section>
  );
};

export default MoodPanel;
