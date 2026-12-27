// src/components/hibi/DayLine.tsx — 日記の下に出す、その日のコンディションと今日の一日（満足度）の1行（2026-12-27 本人の希望）
//
// 見せるだけ。日記の文には書き込まない。片方だけの日はある方だけ、両方無い日は行ごと出さない。押すと、からだのその日。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { shiftDate, type BodyDay } from "../../domain/body";
import { CONDITION, conditionsOf, NO_SKIP } from "../../domain/condition";
import type { PhoneMap } from "../../domain/phone";
import { DEFAULT_SLEEP_GOAL, SLEEP_SCORE_BACK_DAYS, sleepScores } from "../../domain/sleepScore";
import { fetchBodyDays, fetchPhoneDays } from "../../infrastructure/bodyRemote";
import { dayRatingsQ, phoneSkipQ, sleepGoalQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { LINE, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";
import { BODY_SHOW_DAYS, usePhoneDays, type useDayBody } from "./BodyRow";

type Old = { days: number; body: BodyDay[]; phone: PhoneMap };
/** ふだん読む分より前の日の記録。1回読んだら、それより新しい日は読み直さない */
let old: Old | null = null;
let reading: { days: number; done: Promise<Old> } | null = null;
const readOld = (uid: string, days: number): Promise<Old> => {
  if (reading && reading.days >= days) return reading.done;
  const mine = { days, done: Promise.all([fetchBodyDays(uid, days + SLEEP_SCORE_BACK_DAYS), fetchPhoneDays(uid, days + CONDITION.phone.backDays)]).then(([body, phone]) => (old = { days, body, phone })) };
  mine.done.catch(() => {
    if (reading === mine) reading = null; // 読めなかったら、次に開いたときまた読む
  });
  reading = mine;
  return mine.done;
};
/** need＝何日前まで要るか。ふだんの分で足りるなら0 */
const useOld = (need: number): Old | null => {
  const { user } = useAuth();
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!user || need === 0 || (old && old.days >= need)) return;
    let alive = true;
    readOld(user.uid, need).then(() => alive && redraw((n) => n + 1), (e: unknown) => console.error(e));
    return () => {
      alive = false;
    };
  }, [user, need]);
  return need > 0 && old && old.days >= need ? old : null;
};

const DayLine: React.FC<{ date: string; today: string; data: ReturnType<typeof useDayBody>; onOpen: () => void }> = ({ date, today, data, onOpen }) => {
  const mark = useLive(dayRatingsQ).data?.[date];
  const skip = useLiveOr(phoneSkipQ, NO_SKIP);
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [phone] = usePhoneDays();
  const rating = data.ratings[date];
  // コンディションは調子を付けた日だけ。昔の日は、付けてあるときだけ読みに行く
  const need = rating !== undefined && date < shiftDate(today, -BODY_SHOW_DAYS) ? Math.ceil((Date.parse(today) - Date.parse(date)) / 86_400_000) + 1 : 0;
  const past = useOld(need);
  const condition = useMemo(
    () => (rating === undefined ? undefined : conditionsOf({ [date]: rating }, past ? sleepScores(past.body, goal) : data.scores, past ? past.phone : phone, skip)[date]),
    [rating, date, past, goal, data.scores, phone, skip],
  );
  const total = condition?.total ?? null;
  if (date > today || (total === null && mark === undefined)) return null;
  const part = (name: string, value: number, unit: string): React.ReactNode => (
    <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      <span style={{ fontSize: "min(0.74rem, 3.5vw)", color: TEXT_MUTED, marginRight: 6 }}>{name}</span>
      <span style={{ fontSize: "0.92rem", fontWeight: 700 }}>{value}</span>
      <span style={{ fontSize: "0.68rem", color: TEXT_MUTED, marginLeft: 2 }}>{unit}</span>
    </span>
  );
  return (
    <button type="button" onClick={onOpen} style={{ display: "flex", alignItems: "baseline", gap: "min(16px, 3vw)", width: "100%", boxSizing: "border-box", margin: "-8px 0 18px", padding: "10px 12px", textAlign: "left", background: "transparent", border: `1px solid ${LINE}`, borderRadius: 14, color: TEXT_MAIN }}>
      {total !== null && part("コンディション", total, "点")}
      {mark !== undefined && part(date === today ? "今日の一日" : "この日の一日", mark, "/ 5")}
      <span aria-hidden style={{ flex: 1, textAlign: "right", color: TEXT_MUTED }}>›</span>
    </button>
  );
};

export default DayLine;
