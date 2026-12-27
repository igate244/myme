// src/domain/dayRating.ts — 今日の一日：自分で付ける1〜4（4がいちばん良い。2026-12-27 本人「1,2,3,4で良い」「中立の日はないはず」）
//
// 保存は設定 dayMarks（{ "YYYY-MM-DD": 1〜4、消した日は0 }）。1回押すだけ。催促はしない。付けない日があっても困らない。
// 前は3段階の調子（bodyRatings）と5段階の満足度（設定 dayRatings）の2つだった。どちらの記録も書きかえず、読むときに合わせる（「前に戻して」で元の形に戻れるように）。
//   5段階：5→4、4→3（本人の言葉）、2と1はそのまま。まん中の3は、どちらにも寄せずに、付けていない日として出す（押し直してもらう）
//   3段階：1〜4には直さない。字で残し、分析で「3・4の日」「1・2の日」に分けるときだけ、いい・いまいちを入れる（ふつうは入れない）
// 計算の点（condition.ts のコンディション）とは混ぜない。
import { RATING_LABELS, shiftDate } from "./body";
import type { DiaryEntry, FamilyMember, TodoItem } from "./models";
import { namesOf, type Person } from "./people";
import type { ReadBook } from "./readingLog";

export type DayRatings = Record<string, number>;
export const NO_DAYS: DayRatings = {};
export const NO_MIDDLE: string[] = [];
export const DAY_LEVELS = [1, 2, 3, 4] as const;

const normalize = (raw: unknown, min: number, max: number): DayRatings => {
  const out: DayRatings = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [d, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && typeof v === "number" && Number.isInteger(v) && v >= min && v <= max) out[d] = v;
  }
  return out;
};
/** 1〜4。0は、付けたあとに消した日（5段階の頃の値がまた出てこないように残す） */
export const normalizeDayMarks = (raw: unknown): DayRatings => normalize(raw, 0, 4);
/** 5段階だった頃の記録。読むだけ */
export const normalizeDayRatings = (raw: unknown): DayRatings => normalize(raw, 1, 5);

const FROM_FIVE: Record<number, number> = { 5: 4, 4: 3, 2: 2, 1: 1 };
/** 5段階の頃の分と、1〜4で付けた分を合わせた1〜4。同じ日は、1〜4で付けたほう */
export const mergeDayMarks = (five: DayRatings, marks: DayRatings): DayRatings => {
  const out: DayRatings = {};
  for (const [d, v] of Object.entries(five)) if (FROM_FIVE[v]) out[d] = FROM_FIVE[v];
  for (const [d, v] of Object.entries(marks)) {
    if (v === 0) delete out[d];
    else out[d] = v;
  }
  return out;
};
/** 5段階のまん中（3）のまま、まだ押し直していない日 */
export const middleDays = (five: DayRatings, marks: DayRatings): string[] => Object.keys(five).filter((d) => five[d] === 3 && marks[d] === undefined).sort();

/** 1〜4を付けていない日の横に出す、前の記録 */
export const oldWord = (date: string, days: DayRatings, middle: string[], moods: Record<string, number>): string | null =>
  days[date] !== undefined ? null : middle.includes(date) ? "前は 3 / 5" : moods[date] ? `前の調子：${RATING_LABELS[moods[date]]}` : null;

/** 2＝3・4の日、1＝1・2の日 */
export type DaySide = 1 | 2;
export const SIDE_LABELS: Record<DaySide, string> = { 2: "3・4の日", 1: "1・2の日" };
/** 分析でくらべる2つのグループ。1〜4の無い昔の日は、3段階の「いい」「いまいち」だけ入れる */
export const daySides = (days: DayRatings, moods: Record<string, number>): Record<string, DaySide> => {
  const out: Record<string, DaySide> = {};
  for (const [d, v] of Object.entries(moods)) if (v !== 2) out[d] = v === 3 ? 2 : 1;
  for (const [d, v] of Object.entries(days)) out[d] = v >= GOOD_FROM ? 2 : 1;
  return out;
};

/** この時刻から「今日」を付けられるようにする */
export const EVENING = 18;
/** ホームで先に出す日。夜は今日。朝と昼は、付け忘れた昨日があれば昨日（無ければ欄を出さない） */
export const firstDayToRate = (ratings: DayRatings, today: string, hour: number): "today" | "yesterday" | null =>
  hour >= EVENING ? "today" : ratings[shiftDate(today, -1)] === undefined ? "yesterday" : ratings[today] !== undefined ? "today" : null;

/* ------------------------------------------------------------ 3・4の日にあったこと */

/** これだけ付けてから出す。3・4の日と1・2の日は、それぞれこれだけ要る（偶然の差を見せない） */
export const GOOD_NEED = 10;
export const GOOD_EACH = 3;
export const GOOD_FROM = 3;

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
  { key: "read", label: "本を読み終えた" },
];

/** dates の中で1〜4を付けた日を、3・4と1・2に分けて数える。どちらの日にも1日も無かったことは出さない */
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
