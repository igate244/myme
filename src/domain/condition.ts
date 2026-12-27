// src/domain/condition.ts — その日のコンディション（100点＝体調40・睡眠40・スマホ20。2026-12-27 本人と決めた形）
//
// 体調（良・並・悪）を付けた日だけ出す。点はどこにも保存せず、見るたびに計算する＝配点を直せば、前の日の点も全部いっしょに変わる。
// v3.1 で一度、体調を外して睡眠67・スマホ33にしたが、本人は無くすのでなく「一日」と並べたかったので、同じ日の夜に戻した。
// 「一日の評価」ではない（本人「一日の評価にするなら要素が圧倒的に不足」）。一日のほうは自分で付ける1〜4（dayRating.ts）で、この点には混ぜない。
import { NO_SKIP, wasteMin, type PhoneSkip } from "./appKind";
import { RATING_LABELS, formatMinutes } from "./body";
import { DEFAULT_GOALS, phoneGoalOn, type DayGoals } from "./dayGoals";
import { phoneUntil, useText, type PhoneDay, type PhoneMap } from "./phone";
import { pointsAt, type SleepScore } from "./sleepScore";

export type ConditionKey = "mood" | "sleep" | "phone";

/** 配点はここだけ */
export const CONDITION = {
  /** 悪・並・良 */
  mood: { label: "体調", max: 40, points: { 1: 10, 2: 25, 3: 40 } as Record<number, number> },
  /** 睡眠の点 × 0.4 */
  sleep: { label: "睡眠", max: 40 },
  /** 「むだ」に分けたアプリの時間（appKind.ts）が、その日の目標（dayGoals、土日は別）を何分超えたか。目標までは満点、2時間超えると0点。前は、いつもの長さとくらべていた（v3.7まで） */
  phone: { label: "スマホ", max: 20, points: [[0, 20], [120, 0]] },
} as const;

/** 欠けた項目があるときは残りの割合で出す（睡眠の点と同じ）。残りの満点がこれより小さい日（体調だけの日）は点を出さない */
export const CONDITION_MIN_COVER = 60;
/** 途中の日のスマホは、この時刻までの分が届いてから点に入れる（朝のうちは、目標より短いに決まっているので） */
export const PHONE_COUNT_FROM = 18;

export type ConditionItem = {
  key: ConditionKey;
  label: string;
  max: number;
  /** 記録が無いときは null */
  got: number | null;
  /** 並びに出すひとこと */
  note: string;
};
export type Condition = {
  /** 0〜100。出せない日は null */
  total: number | null;
  items: ConditionItem[];
  got: number;
  cover: number;
  /** スマホが途中までの分なので、あとで変わるかもしれない */
  open: boolean;
};

const partial = (p: PhoneDay): { text: string; early: boolean } | null => {
  const text = phoneUntil(p);
  return text === "" || p.untilMs === null ? null : { text, early: new Date(p.untilMs).getHours() < PHONE_COUNT_FROM };
};

const phoneItem = (p: PhoneDay | undefined, skip: PhoneSkip, goal: number): { got: number | null; note: string; open: boolean } => {
  const used = wasteMin(p, skip);
  if (!p || used === null) return { got: null, note: p?.totalMin == null ? "使用時間の記録なし" : "アプリの内訳なし", open: false };
  const now = partial(p);
  if (now?.early) return { got: null, note: `${now.text}。${PHONE_COUNT_FROM}時すぎの分から点に入る`, open: true };
  const got = Math.round(pointsAt(CONDITION.phone.points, used - goal));
  const value = formatMinutes(used);
  if (now) return { got, note: `${now.text} むだ ${value}　目標 ${formatMinutes(goal)}`, open: true };
  const gap = Math.abs(used - goal);
  return { got, note: `むだ ${value}　${gap === 0 ? "目標ちょうど" : `目標より${useText(gap)}${used > goal ? "長い" : "短い"}`}`, open: false };
};

/** 体調を付けた日の点。体調の無い日は入らない */
export const conditionsOf = (ratings: Record<string, number>, scores: Record<string, SleepScore>, phone: PhoneMap, skip: PhoneSkip = NO_SKIP, goals: DayGoals = DEFAULT_GOALS): Record<string, Condition> => {
  const out: Record<string, Condition> = {};
  for (const [date, rating] of Object.entries(ratings)) {
    const mood = CONDITION.mood.points[rating];
    if (mood === undefined) continue;
    const sleep = scores[date]?.total ?? null;
    const p = phoneItem(phone[date], skip, phoneGoalOn(goals, date));
    const items: ConditionItem[] = [
      { key: "mood", label: CONDITION.mood.label, max: CONDITION.mood.max, got: mood, note: RATING_LABELS[rating] },
      { key: "sleep", label: CONDITION.sleep.label, max: CONDITION.sleep.max, got: sleep === null ? null : Math.round((sleep * CONDITION.sleep.max) / 100), note: sleep === null ? "睡眠の点なし" : `睡眠の点 ${sleep}` },
      { key: "phone", label: CONDITION.phone.label, max: CONDITION.phone.max, got: p.got, note: p.note },
    ];
    const has = items.filter((i) => i.got !== null);
    const cover = has.reduce((a, i) => a + i.max, 0);
    const got = has.reduce((a, i) => a + (i.got as number), 0);
    out[date] = { total: cover < CONDITION_MIN_COVER ? null : Math.round((got / cover) * 100), items, got, cover, open: p.open };
  }
  return out;
};

/** 欠けた項目があるときの説明（全部そろっていれば null） */
export const conditionNote = (c: Condition): { text: string; sum: string } | null => {
  const missing = c.items.filter((i) => i.got === null);
  if (missing.length === 0) return null;
  const names = missing.map((i) => i.label).join("と");
  return c.total === null
    ? { text: `${names}が入っていないので、点は出していない`, sum: "" }
    : { text: `${names}が入っていないので、残りの割合で計算した`, sum: `${c.got} / ${c.cover} → ${c.total}点` };
};
