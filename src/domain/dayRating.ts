// src/domain/dayRating.ts — 今日の一日：自分で付ける満足度（1〜5。2026-12-27 本人と決めた形）
//
// 保存は設定 dayRatings（{ "YYYY-MM-DD": 1〜5 }）。1回押すだけ。催促はしない。付けない日があっても困らない。
// 計算の点（condition.ts のコンディション）とは混ぜない。月のグラフで重ねて見るだけ。
import { shiftDate } from "./body";
import type { DiaryEntry, FamilyMember, TodoItem } from "./models";
import { namesOf, type Person } from "./people";
import type { ReadBook } from "./readingLog";

export type DayRatings = Record<string, number>;
export const DAY_LEVELS = [1, 2, 3, 4, 5] as const;
/** はしの2つだけに付ける言葉 */
export const DAY_WORDS: Record<number, string> = { 1: "いまいち", 5: "最高" };

export const normalizeDayRatings = (raw: unknown): DayRatings => {
  const out: DayRatings = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [d, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5) out[d] = v;
  }
  return out;
};

/** この時刻から「今日」を付けられるようにする */
export const EVENING = 18;
/** ホームで先に出す日。夜は今日。朝と昼は、付け忘れた昨日があれば昨日（無ければ欄を出さない） */
export const firstDayToRate = (ratings: DayRatings, today: string, hour: number): "today" | "yesterday" | null =>
  hour >= EVENING ? "today" : ratings[shiftDate(today, -1)] === undefined ? "yesterday" : ratings[today] !== undefined ? "today" : null;

/* ------------------------------------------------------------ 満足度が4以上の日にあったこと */

/** これだけ付けてから出す。4以上の日とほかの日は、それぞれこれだけ要る（偶然の差を見せない） */
export const GOOD_NEED = 10;
export const GOOD_EACH = 3;
export const GOOD_FROM = 4;

const FAMILY_WORDS = ["家族", "子どもたち", "子供たち", "こどもたち", "妻", "嫁さん"];
/** 日記でその家族だと分かる言葉：名前・人のページの呼び方・「花子」の「花ちゃん」のような縮めた呼び方。家族は、本人が登録したパートナーと子どもだけ */
export const familyWords = (members: FamilyMember[], people: Person[] = []): string[] => {
  const out = new Set(FAMILY_WORDS);
  for (const m of members) {
    const name = m.name.trim();
    if (m.role === "other" || name.length < 2) continue;
    out.add(name);
    if (/^[\u4e00-\u9fff]/.test(name)) for (const x of ["ちゃん", "くん", "君"]) out.add(`${name[0]}${x}`);
    const p = people.find((x) => x.category === "family" && (x.givenName === name || x.name.replace(/\s/g, "").endsWith(name)));
    if (p) for (const x of namesOf(p)) if (x.length >= 2) out.add(x);
  }
  return [...out];
};

/** あったことの種類ごとの、その日の集まり。まだ読めていないものは undefined（その行を出さない） */
export type DayFacts = { family?: Set<string>; todo?: Set<string>; read?: Set<string> };
export const familyDates = (entries: DiaryEntry[], words: string[]): Set<string> => new Set(entries.filter((e) => words.some((w) => e.text.includes(w))).map((e) => e.date));
export const todoDates = (todos: TodoItem[]): Set<string> => new Set(todos.flatMap((t) => (t.doneAt ? [t.doneAt] : [])));
export const readDates = (books: ReadBook[]): Set<string> => new Set(books.flatMap((b) => b.finishes.map((f) => f.date)));

export type GoodRow = { label: string; good: number; other: number };
export type GoodDays = { rated: number; good: number; other: number; ready: boolean; rows: GoodRow[] };
const FACTS: { key: keyof DayFacts; label: string }[] = [
  { key: "family", label: "家族と過ごした" },
  { key: "todo", label: "ToDoが進んだ" },
  { key: "read", label: "本や漫画を読み終えた" },
];

/** dates の中で満足度を付けた日を、4以上とほかに分けて数える。どちらの日にも1日も無かったことは出さない */
export const goodDays = (dates: string[], ratings: DayRatings, facts: DayFacts): GoodDays => {
  const rated = dates.filter((d) => ratings[d] !== undefined);
  const good = rated.filter((d) => ratings[d] >= GOOD_FROM);
  const other = rated.filter((d) => ratings[d] < GOOD_FROM);
  const rows = FACTS.flatMap(({ key, label }) => {
    const on = facts[key];
    if (!on) return [];
    const row = { label, good: good.filter((d) => on.has(d)).length, other: other.filter((d) => on.has(d)).length };
    return row.good + row.other === 0 ? [] : [row];
  });
  return { rated: rated.length, good: good.length, other: other.length, ready: rated.length >= GOOD_NEED && good.length >= GOOD_EACH && other.length >= GOOD_EACH, rows };
};
