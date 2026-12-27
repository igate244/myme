// src/components/home/DayCard.tsx — ホームの「今日の一日」：満足度を1〜5から1回押すだけ（2026-12-27 本人「今日の一日はあり、下の実績はなくても良い、昨日のも入力できるといい」）
//
// 夜（18時〜）は今日、付け忘れた翌朝は昨日が先に出る。朝と昼に、昨日の分がもうあれば出さない。
// その日あったことは並べない。催促もしない（付けなくても、印や言葉は出さない）。もう一度押すと消える。
import React, { useState } from "react";
import { shiftDate } from "../../domain/body";
import { DAY_LEVELS, DAY_WORDS, EVENING, firstDayToRate, type DayRatings } from "../../domain/dayRating";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { useToday } from "../../hooks/useToday";
import { dayRatingsQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { ACCENT, errorTextStyle, LINE, LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { homeCard } from "./parts";

const AWAY_MS = 5 * 60_000;
const isEvening = (): boolean => new Date().getHours() >= EVENING;

const Card: React.FC<{ today: string; ratings: DayRatings }> = ({ today, ratings }) => {
  const store = useLifeStore();
  const { error, run } = useSaving();
  // どちらを先に出すかは、開いたときに1回だけ決める（昨日の分を押したとたんに欄が消えないように）
  const [side, setSide] = useState(() => firstDayToRate(ratings, today, new Date().getHours()));
  if (side === null) return null;
  const date = side === "today" ? today : shiftDate(today, -1);
  return (
    <section role="group" aria-label={side === "today" ? "今日の一日" : "昨日の一日"} style={{ ...homeCard, padding: "11px 16px 12px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <strong style={{ fontSize: "0.96rem", whiteSpace: "nowrap" }}>{side === "today" ? "今日の一日" : "昨日の一日"}</strong>
        <div style={{ display: "flex", padding: 3, borderRadius: 13, background: LINE }}>
          {(["yesterday", "today"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={s === side} onClick={() => setSide(s)} style={{ minWidth: 58, minHeight: 34, padding: "0 12px", border: "none", borderRadius: 10, background: s === side ? LINE_2 : "transparent", color: s === side ? TEXT_MAIN : TEXT_SUB, fontSize: "0.78rem", fontWeight: s === side ? 700 : 400, whiteSpace: "nowrap" }}>
              {s === "today" ? "今日" : "昨日"}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", marginTop: 10 }}>
        {DAY_LEVELS.map((n) => {
          const on = ratings[date] === n;
          return (
            <button key={n} type="button" aria-pressed={on} aria-label={`満足度 ${n}${DAY_WORDS[n] ? `（${DAY_WORDS[n]}）` : ""}`} onClick={() => void run(() => store.saveDayRating(date, on ? null : n), "保存できなかった。電波の良いところでもう一度押してみて")} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, padding: 0, background: "transparent", border: "none" }}>
              <span style={{ width: 44, height: 44, boxSizing: "border-box", borderRadius: 99, display: "grid", placeItems: "center", background: on ? ACCENT : "transparent", border: `1px solid ${on ? ACCENT : TEXT_MUTED}`, color: on ? "#1a160f" : TEXT_SUB, fontSize: "1.06rem", fontWeight: on ? 800 : 500 }}>{n}</span>
              <span style={{ minHeight: "1.2em", fontSize: "0.68rem", lineHeight: 1.2, color: TEXT_MUTED, whiteSpace: "nowrap" }}>{DAY_WORDS[n] ?? ""}</span>
            </button>
          );
        })}
      </div>
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "8px 0 0" }}>{error}</div>}
    </section>
  );
};

const DayCard: React.FC = () => {
  const { data } = useLive(dayRatingsQ); // 読めるまでは出さない（付けたかどうかが分からないうちに、昨日の欄を出さない）
  const [visit, setVisit] = useState(0);
  const [evening, setEvening] = useState(isEvening);
  const today = useToday((_, backMs) => {
    setEvening(isEvening());
    if (backMs > AWAY_MS) setVisit((v) => v + 1);
  });
  return data === undefined ? null : <Card key={`${today}-${evening}-${visit}`} today={today} ratings={data} />;
};

export default DayCard;
