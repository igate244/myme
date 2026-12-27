// src/components/hibi/BodyRow.tsx — 日記の下の1段：その日のコンディションと睡眠の時間（押すと、からだのその日）と、今日の一日（1〜4）
//
// 点は1つだけ出す（2026-12-27 本人「からだの点とコンディションの点が分からん」）。睡眠の点は、からだの中だけ。日記の文には書き込まない。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { shiftDate, type BodyDay } from "../../domain/body";
import { CONDITION, conditionOf, NO_SKIP } from "../../domain/condition";
import type { PhoneMap } from "../../domain/phone";
import { SLEEP_SCORE_BACK_DAYS, DEFAULT_SLEEP_GOAL, sleepScores, type SleepScore } from "../../domain/sleepScore";
import { dayMiddleQ, dayRatingsQ, phoneSkipQ, sleepGoalQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { DAY_LEVELS, NO_DAYS, NO_MIDDLE, oldWord } from "../../domain/dayRating";
import { getTodayString } from "../../utils/dateUtils";
import { fetchBodyDays, fetchPhoneDays, fetchRatings, loadCachedBodyDays, loadCachedPhoneDays, loadCachedRatings, type RatingMap } from "../../infrastructure/bodyRemote";
import { choice, errorTextStyle, glass, NUM, soft, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

/** 何度も開くので、全部読み直すのは5分に1回まで（間は端末の控え） */
const FRESH_MS = 5 * 60_000;
let readAt = 0;

/** 前の3段階の調子（2026-12-27 まで付けていた分。今は読むだけ） */
const useOldMoods = (): RatingMap => {
  const { user } = useAuth();
  const [moods, setMoods] = useState<RatingMap>(loadCachedRatings);
  useEffect(() => {
    if (!user || Date.now() - readAt < FRESH_MS) return;
    fetchRatings(user.uid).then(
      (map) => {
        readAt = Date.now();
        setMoods(map);
      },
      (e: unknown) => console.error(e),
    );
  }, [user]);
  return moods;
};

/** 日記とホームに出す日数。睡眠の点の「いつも」のために、この前の分も余分に読む */
export const BODY_SHOW_DAYS = 90;
export type BodyView = { body: BodyDay[]; scores: Record<string, SleepScore> };

/** 届いた記録を読む（ホームと日記で同じ）。読み直すのは5分に1回まで。裏から戻ったときも、新しい記録が届いているか見に行く */
export type ReadState = "reading" | "ok" | "failed";
const reader = <T,>(cached: () => T, fetch: (uid: string) => Promise<T>): (() => [T, ReadState]) => {
  let lastRead: { at: number; list: Promise<T> } | null = null;
  return () => {
    const { user } = useAuth();
    const [got, setGot] = useState<T>(cached);
    const [state, setState] = useState<ReadState>("reading");
    useEffect(() => {
      if (!user) return;
      let alive = true;
      const read = (): void => {
        if (document.visibilityState === "hidden") return;
        if (!lastRead || Date.now() - lastRead.at >= FRESH_MS) lastRead = { at: Date.now(), list: fetch(user.uid) };
        const mine = lastRead;
        mine.list.then(
          (list) => {
            if (!alive) return;
            setGot(() => list);
            setState("ok");
          },
          (e: unknown) => {
            console.error(e);
            if (alive) setState("failed");
            if (lastRead === mine) lastRead = null; // 読めなかったら、次に開いたときまた読む
          },
        );
      };
      read();
      document.addEventListener("visibilitychange", read);
      return () => {
        alive = false;
        document.removeEventListener("visibilitychange", read);
      };
    }, [user]);
    return [got, state];
  };
};
const useBody = reader<BodyDay[]>(loadCachedBodyDays, (uid) => fetchBodyDays(uid, BODY_SHOW_DAYS + SLEEP_SCORE_BACK_DAYS));
/** スマホの使用時間（中継アプリ1.7〜）。ホームと日記の下が読む */
export const usePhoneDays = reader<PhoneMap>(loadCachedPhoneDays, (uid) => fetchPhoneDays(uid, BODY_SHOW_DAYS + CONDITION.phone.backDays));

/** からだの計測と睡眠の点（ホームと日記で同じ） */
export const useBodyDays = (): BodyView => {
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [body] = useBody();
  return useMemo(() => {
    const from = shiftDate(getTodayString(), -BODY_SHOW_DAYS);
    return { body: body.filter((d) => d.date >= from), scores: sleepScores(body, goal) };
  }, [body, goal]);
};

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

/** からだの計測と、前の調子。日付を動かしても読み直さないよう、日記の画面が1つだけ持つ */
export const useDayBody = () => ({ ...useBodyDays(), moods: useOldMoods() });

const small: React.CSSProperties = { fontSize: "0.7rem", color: TEXT_MUTED };

const BodyRow: React.FC<{ date: string; today: string; data: ReturnType<typeof useDayBody>; onOpen: () => void }> = ({ date, today, data, onOpen }) => {
  const store = useLifeStore();
  const { error, run } = useSaving();
  const days = useLiveOr(dayRatingsQ, NO_DAYS);
  const middle = useLiveOr(dayMiddleQ, NO_MIDDLE);
  const skip = useLiveOr(phoneSkipQ, NO_SKIP);
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [phone] = usePhoneDays();
  const mark = days[date];
  // ふだん読む分より前の日は、一日を付けてある日だけ読みに行く
  const need = (mark !== undefined || data.moods[date] !== undefined) && date < shiftDate(today, -BODY_SHOW_DAYS) ? Math.ceil((Date.parse(today) - Date.parse(date)) / 86_400_000) + 1 : 0;
  const past = useOld(need);
  const total = useMemo(() => {
    const [scores, used] = past ? [sleepScores(past.body, goal), past.phone] : [data.scores, phone];
    return conditionOf(date, scores, used, skip)?.total ?? null;
  }, [date, past, goal, data.scores, phone, skip]);
  const sleep = (past?.body ?? data.body).find((b) => b.date === date)?.sleepMin ?? null;
  if (date > today && sleep === null) return null;
  const old = oldWord(date, days, middle, data.moods);
  return (
    <div style={{ ...glass, padding: "11px 12px 12px 18px", marginBottom: 18 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 8px" }}>
        <button type="button" onClick={onOpen} style={{ flex: "1 0 auto", maxWidth: "100%", textAlign: "left", display: "grid", gridTemplateColumns: "auto auto 1fr", columnGap: 9, alignItems: "baseline", background: "transparent", border: "none", padding: "2px 0", color: TEXT_MAIN, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
          <span style={small}>コンディション</span>
          <span style={{ fontSize: "1.12rem", ...NUM }}>
            {total ?? "–"}
            {total !== null && <span style={{ ...small, marginLeft: 2 }}>点</span>}
          </span>
          <span aria-hidden style={{ color: TEXT_MUTED }}>›</span>
          <span style={small}>睡眠</span>
          <span style={{ fontSize: "0.92rem", ...NUM }}>{sleep === null ? "–" : hm(sleep)}</span>
        </button>
        {date <= today && (
          <div role="group" aria-label={date === today ? "今日の一日" : "この日の一日"} style={{ flex: "0 1 11rem", marginLeft: "auto" }}>
            <div style={{ ...small, marginBottom: 5, whiteSpace: "nowrap" }}>
              {date === today ? "今日の一日" : "この日の一日"}
              {old && <span style={{ marginLeft: 8 }}>{old}</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 5 }}>
              {DAY_LEVELS.map((n) => {
                const on = mark === n;
                return (
                  <button key={n} type="button" aria-pressed={on} aria-label={`一日 ${n}`} onClick={() => void run(() => store.saveDayRating(date, on ? null : n), "保存できなかった。電波の良いところでもう一度押してみて")} style={{ height: 40, padding: 0, borderRadius: 99, ...choice, color: TEXT_SUB, ...(on ? soft : {}), fontSize: "0.98rem", ...NUM, fontWeight: on ? 600 : 400 }}>
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "8px 0 0" }}>{error}</div>}
    </div>
  );
};

export default BodyRow;
