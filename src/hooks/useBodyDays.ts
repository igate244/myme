// src/hooks/useBodyDays.ts — ホームが読む、からだの計測とスマホの使用時間。体調（良・並・悪）の読み書きは、日記とホームで同じ
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { shiftDate, type BodyDay } from "../domain/body";
import { CONDITION } from "../domain/condition";
import type { PhoneMap } from "../domain/phone";
import { DEFAULT_SLEEP_GOAL, SLEEP_SCORE_BACK_DAYS, sleepScores, type SleepScore } from "../domain/sleepScore";
import { cacheRating, fetchBodyDays, fetchPhoneDays, fetchRatings, loadCachedBodyDays, loadCachedPhoneDays, loadCachedRatings, saveRating, type RatingMap } from "../infrastructure/bodyRemote";
import { sleepGoalQ } from "../store/queries";
import { useLiveOr } from "../store/useLive";
import { getTodayString } from "../utils/dateUtils";

/** ホームは何度も開くので、体調を全部読み直すのは5分に1回まで（間は端末の控え） */
const FRESH_MS = 5 * 60_000;
let readAt = 0;

/** 体調の読み書き（ホームと日記で同じ） */
export const useRatings = () => {
  const { user } = useAuth();
  const [ratings, setRatings] = useState<RatingMap>(loadCachedRatings);
  /** 読んでいる間に押した分。あとから届いた古い記録で消さない */
  const pressed = useRef(new Map<string, number | null>());

  useEffect(() => {
    if (!user || Date.now() - readAt < FRESH_MS) return;
    fetchRatings(user.uid).then(
      (map) => {
        readAt = Date.now();
        setRatings([...pressed.current].reduce((m, [date, value]) => cacheRating(m, date, value), map));
      },
      (e: unknown) => console.error(e),
    );
  }, [user]);

  /** からだの画面と同じ記録（bodyRatings）。押した段階をもう一度押すと消える */
  const changeRating = async (date: string, value: number | null): Promise<void> => {
    if (!user) return;
    const before = ratings[date] ?? null;
    pressed.current.set(date, value);
    setRatings((cur) => cacheRating(cur, date, value));
    try {
      await saveRating(user.uid, date, value);
    } catch (e) {
      if (pressed.current.get(date) === value) {
        // そのあと押し直していなければ、元に戻す
        pressed.current.set(date, before);
        setRatings((cur) => cacheRating(cur, date, before));
      }
      throw e;
    }
  };
  return { ratings, changeRating };
};

/** ホームに出す日数。睡眠の点の「いつも」のために、この前の分も余分に読む */
export const BODY_SHOW_DAYS = 90;
export type BodyView = { body: BodyDay[]; scores: Record<string, SleepScore> };

/** 届いた記録を読む。読み直すのは5分に1回まで。裏から戻ったときも、新しい記録が届いているか見に行く */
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
/** スマホの使用時間（中継アプリ1.7〜） */
export const usePhoneDays = reader<PhoneMap>(loadCachedPhoneDays, (uid) => fetchPhoneDays(uid, BODY_SHOW_DAYS + CONDITION.phone.backDays));

/** からだの計測と睡眠の点 */
export const useBodyDays = (): BodyView => {
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const [body] = useBody();
  return useMemo(() => {
    const from = shiftDate(getTodayString(), -BODY_SHOW_DAYS);
    return { body: body.filter((d) => d.date >= from), scores: sleepScores(body, goal) };
  }, [body, goal]);
};
