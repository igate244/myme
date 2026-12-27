// src/components/hibi/BodyRow.tsx — その日のからだ（押すとくわしく）と調子（3段階）の1行
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { RATING_LABELS, shiftDate, type BodyDay } from "../../domain/body";
import { CONDITION, conditionsOf, NO_SKIP } from "../../domain/condition";
import type { PhoneMap } from "../../domain/phone";
import { SLEEP_SCORE_BACK_DAYS, DEFAULT_SLEEP_GOAL, sleepScores, type SleepScore } from "../../domain/sleepScore";
import { dayRatingsQ, phoneSkipQ, sleepGoalQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { DAY_LEVELS } from "../../domain/dayRating";
import { getTodayString } from "../../utils/dateUtils";
import { cacheRating, fetchBodyDays, fetchPhoneDays, fetchRatings, loadCachedBodyDays, loadCachedPhoneDays, loadCachedRatings, saveRating, type RatingMap } from "../../infrastructure/bodyRemote";
import { choice, glass, NUM, soft, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

/** ホームは何度も開くので、調子を全部読み直すのは5分に1回まで（間は端末の控え） */
const FRESH_MS = 5 * 60_000;
let readAt = 0;

/** 調子の読み書き（ホームと日記で同じ） */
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
  const changeRating = (date: string, value: number | null): void => {
    if (!user) return;
    const before = ratings[date] ?? null;
    pressed.current.set(date, value);
    setRatings((cur) => cacheRating(cur, date, value));
    saveRating(user.uid, date, value).catch((e: unknown) => {
      console.error(e);
      if (pressed.current.get(date) !== value) return; // そのあと押し直している
      pressed.current.set(date, before);
      setRatings((cur) => cacheRating(cur, date, before));
    });
  };
  return { ratings, changeRating };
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
/** スマホの使用時間（中継アプリ1.7〜）。ホームと、日記の下の1行が読む */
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

/** からだの計測と調子。日付を動かしても読み直さないよう、日記の画面が1つだけ持つ */
export const useDayBody = () => ({ ...useBodyDays(), ...useRatings() });

const BodyRow: React.FC<{ date: string; today: string; data: ReturnType<typeof useDayBody>; onOpen: () => void }> = ({ date, today, data, onOpen }) => {
  const { body, scores } = data;
  const bd = body.find((b) => b.date === date);
  const [phone] = usePhoneDays();
  const skip = useLiveOr(phoneSkipQ, NO_SKIP);
  const mark = useLive(dayRatingsQ).data?.[date];
  const total = useMemo(() => conditionsOf(scores, phone, skip)[date]?.total ?? null, [scores, phone, skip, date]);
  const store = useLifeStore();
  const { run } = useSaving();
  if (date > today && bd?.sleepMin == null) return null;
  /** 1〜4を付けていない昔の日は、前の3段階の調子を字で残す */
  const old = mark === undefined && data.ratings[date] ? RATING_LABELS[data.ratings[date]] : null;
  const small: React.CSSProperties = { fontSize: "0.7rem", color: TEXT_MUTED };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 10px", ...glass, padding: "11px 12px 12px 18px", marginBottom: 18 }}>
      <button type="button" onClick={onOpen} style={{ flex: "1 0 auto", maxWidth: "100%", textAlign: "left", display: "grid", gridTemplateColumns: "auto auto 1fr", columnGap: 9, alignItems: "baseline", background: "transparent", border: "none", padding: 0, color: TEXT_MAIN, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        <span style={small}>コンディション</span>
        <span style={{ fontSize: "1.12rem", ...NUM }}>{total ?? "–"}<span style={{ ...small, marginLeft: 2 }}>{total === null ? "" : "点"}</span></span>
        <span style={{ color: TEXT_MUTED, textAlign: "left" }}>›</span>
        <span style={small}>睡眠</span>
        <span style={{ fontSize: "0.92rem", ...NUM }}>{bd?.sleepMin != null ? hm(bd.sleepMin) : "–"}</span>
      </button>
      {date <= today && (
        <div role="group" aria-label="今日の一日" style={{ marginLeft: "auto" }}>
          <div style={{ ...small, marginBottom: 5, textAlign: "left" }}>{date === today ? "今日の一日" : "この日の一日"}{old && <span style={{ marginLeft: 10 }}>前の調子：{old}</span>}</div>
          <div style={{ display: "flex", gap: 5 }}>
            {DAY_LEVELS.map((n) => {
              const on = mark === n;
              return (
                <button key={n} type="button" aria-pressed={on} aria-label={`一日 ${n}`} onClick={() => void run(() => store.saveDayRating(date, on ? null : n), "保存できなかった")} style={{ width: 40, height: 38, padding: 0, borderRadius: 99, ...choice, color: TEXT_SUB, ...(on ? soft : {}), fontSize: "0.98rem", ...NUM, fontWeight: on ? 600 : 400 }}>
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default BodyRow;
