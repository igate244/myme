// src/components/hibi/BodyRow.tsx — その日のからだ（押すとくわしく）と調子（3段階）の1行
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { RATING_LABELS, shiftDate, type BodyDay } from "../../domain/body";
import { CONDITION } from "../../domain/condition";
import type { PhoneMap } from "../../domain/phone";
import { SLEEP_SCORE_BACK_DAYS, DEFAULT_SLEEP_GOAL, sleepScores, type SleepScore } from "../../domain/sleepScore";
import { sleepGoalQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { getTodayString } from "../../utils/dateUtils";
import { cacheRating, fetchBodyDays, fetchPhoneDays, fetchRatings, loadCachedBodyDays, loadCachedPhoneDays, loadCachedRatings, saveRating, type RatingMap } from "../../infrastructure/bodyRemote";
import { choice, glass, SECTION_COLORS, soft, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, cardLabelStyle } from "../uiStyles";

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
  const { body, scores, ratings, changeRating } = data;
  const bd = body.find((b) => b.date === date);
  const score = bd ? scores[date]?.total : null;
  if (date > today && !(bd && (bd.sleepMin !== null || bd.steps !== null))) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, ...glass, padding: "8px 10px 8px 18px", marginBottom: 18 }}>
      <button
        type="button"
        onClick={onOpen}
        style={{ flex: "1 0 auto", maxWidth: "100%", textAlign: "left", display: "flex", gap: 10, alignItems: "center", background: "transparent", border: "none", padding: "6px 0", color: TEXT_MAIN, overflow: "hidden", whiteSpace: "nowrap" }}
      >
        <span style={{ ...cardLabelStyle, marginBottom: 0, color: SECTION_COLORS.body, flexShrink: 0 }}>からだ</span>
        {/* 睡眠・睡眠の点・歩数を重ねる（1行だと調子のボタンに押されて切れる） */}
        <span style={{ display: "flex", flexDirection: "column", fontSize: "0.82rem", lineHeight: 1.35, minWidth: 0 }}>
          {bd?.sleepMin != null && (
            <span>
              {hm(bd.sleepMin)}
              <span style={{ color: TEXT_MUTED, fontSize: "0.68rem" }}> 睡眠</span>
            </span>
          )}
          {score != null && (
            <span>
              {score}
              <span style={{ color: TEXT_MUTED, fontSize: "0.68rem" }}> 点</span>
            </span>
          )}
          {bd?.steps != null && (
            <span>
              {bd.steps.toLocaleString()}
              <span style={{ color: TEXT_MUTED, fontSize: "0.68rem" }}> 歩</span>
            </span>
          )}
        </span>
        <span style={{ color: TEXT_MUTED, flexShrink: 0 }}>›</span>
      </button>
      {/* 字が大きい・画面がせまいときは、ボタンごと次の段へ（左の数字が切れないように） */}
      {date <= today && (
        <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          {[1, 2, 3].map((n) => {
          const on = ratings[date] === n;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              aria-label={`調子：${RATING_LABELS[n]}`}
              onClick={() => changeRating(date, on ? null : n)}
              style={{ flexShrink: 0, padding: "7px 9px", borderRadius: 99, ...choice, color: TEXT_SUB, ...(on ? soft : {}), fontSize: "0.78rem", fontWeight: on ? 600 : 400 }}
            >
              {RATING_LABELS[n]}
            </button>
          );
          })}
        </div>
      )}
    </div>
  );
};

export default BodyRow;
