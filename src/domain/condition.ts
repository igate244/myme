// src/domain/condition.ts — その日のコンディション（100点＝体調40・睡眠40・スマホ20。2026-12-27 本人と決めた形）
//
// 体調（良・並・悪）を付けた日だけ出す。点はどこにも保存せず、見るたびに計算する＝配点を直せば、前の日の点も全部いっしょに変わる。
// v3.1 で一度、体調を外して睡眠67・スマホ33にしたが、本人は無くすのでなく「一日」と並べたかったので、同じ日の夜に戻した。
// 「一日の評価」ではない（本人「一日の評価にするなら要素が圧倒的に不足」）。一日のほうは自分で付ける1〜4（dayRating.ts）で、この点には混ぜない。
import { RATING_LABELS, formatMinutes, shiftDate } from "./body";
import { phoneUntil, useText, type PhoneDay, type PhoneMap } from "./phone";
import { pointsAt, type SleepScore } from "./sleepScore";

export type ConditionKey = "mood" | "sleep" | "phone";

/** 配点はここだけ */
export const CONDITION = {
  /** 悪・並・良 */
  mood: { label: "体調", max: 40, points: { 1: 10, 2: 25, 3: 40 } as Record<number, number> },
  /** 睡眠の点 × 0.4 */
  sleep: { label: "睡眠", max: 40 },
  /** いつも（前の28日の平均）より何分長いか。短い日と、15分までの差は満点。2時間15分長いと0点 */
  phone: { label: "スマホ", max: 20, points: [[15, 20], [135, 0]], backDays: 28, need: 7 },
} as const;

/** 欠けた項目があるときは残りの割合で出す（睡眠の点と同じ）。残りの満点がこれより小さい日（体調だけの日）は点を出さない */
export const CONDITION_MIN_COVER = 60;
/** 途中の日のスマホは、この時刻までの分が届いてから点に入れる（朝のうちは、いつもより短いに決まっているので） */
export const PHONE_COUNT_FROM = 18;

export type ConditionItem = {
  key: ConditionKey;
  label: string;
  max: number;
  /** 記録が無い・まだくらべられないときは null */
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

/** コンディションに数えないアプリの名前（設定 phoneSkip = { apps: [...] }） */
export type PhoneSkip = { apps: string[] };
export const NO_SKIP: PhoneSkip = { apps: [] };
export const normalizePhoneSkip = (raw: unknown): PhoneSkip => {
  const apps = (raw as { apps?: unknown } | null | undefined)?.apps;
  const list = Array.isArray(apps) ? [...new Set(apps.filter((a): a is string => typeof a === "string" && a.trim() !== ""))] : [];
  return list.length === 0 ? NO_SKIP : { apps: list };
};

/** 数えないアプリの分（分）。届いているのは長い順に10個までなので、それより短いアプリの分は引けない */
export const skippedMin = (p: PhoneDay, skip: PhoneSkip): number => p.apps.filter((a) => skip.apps.includes(a.name)).reduce((a, b) => a + b.min, 0);
const countedMin = (p: PhoneDay | undefined, skip: PhoneSkip): number | null => (p?.totalMin == null ? null : Math.max(0, p.totalMin - skippedMin(p, skip)));

const partial = (p: PhoneDay): { text: string; early: boolean } | null => {
  const text = phoneUntil(p);
  return text === "" || p.untilMs === null ? null : { text, early: new Date(p.untilMs).getHours() < PHONE_COUNT_FROM };
};

const phoneItem = (date: string, phone: PhoneMap, skip: PhoneSkip): { got: number | null; note: string; open: boolean } => {
  const S = CONDITION.phone;
  const p = phone[date];
  const used = countedMin(p, skip);
  if (!p || used === null) return { got: null, note: "使用時間の記録なし", open: false };
  const now = partial(p);
  if (now?.early) return { got: null, note: `${now.text}。${PHONE_COUNT_FROM}時すぎの分から点に入る`, open: true };
  const before: number[] = [];
  for (let i = 1; i <= S.backDays; i++) {
    const q = phone[shiftDate(date, -i)];
    const min = q && !partial(q) ? countedMin(q, skip) : null;
    if (min !== null) before.push(min);
  }
  const value = formatMinutes(used);
  if (before.length < S.need) return { got: null, note: `${value}　いつもの長さは、あと${S.need - before.length}日で出せる`, open: now !== null };
  const usual = before.reduce((a, b) => a + b, 0) / before.length;
  const got = Math.round(pointsAt(S.points, used - usual));
  const gap = Math.round(Math.abs(used - usual));
  if (now) return { got, note: `${now.text} ${value}　いつもは1日 ${formatMinutes(usual)}`, open: true };
  return { got, note: `${value}　${gap < 5 ? "いつもとほぼ同じ" : `いつもより${useText(gap)}${used > usual ? "長い" : "短い"}`}`, open: false };
};

/** 体調を付けた日の点。体調の無い日は入らない */
export const conditionsOf = (ratings: Record<string, number>, scores: Record<string, SleepScore>, phone: PhoneMap, skip: PhoneSkip = NO_SKIP): Record<string, Condition> => {
  const out: Record<string, Condition> = {};
  for (const [date, rating] of Object.entries(ratings)) {
    const mood = CONDITION.mood.points[rating];
    if (mood === undefined) continue;
    const sleep = scores[date]?.total ?? null;
    const p = phoneItem(date, phone, skip);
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

/** 選べるアプリ：届いている日に出てくるもの（合計の長い順）と、もう選んであるもの */
export const appChoices = (phone: PhoneMap, skip: PhoneSkip, max = 20): string[] => {
  const sum = new Map<string, number>();
  for (const p of Object.values(phone)) for (const a of p.apps) sum.set(a.name, (sum.get(a.name) ?? 0) + a.min);
  const used = [...sum.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  return [...skip.apps, ...used.filter((n) => !skip.apps.includes(n)).slice(0, max)];
};
