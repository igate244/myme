// src/domain/future.ts — これから（家族の未来年表）を組み立てる（テスト済みの純粋関数）
//
//   * やりたいこと：「〇〇が〇歳までに」なら誕生日から日付を出す。期限だけならその日。どちらも無ければ「いつか」
//   * 手紙：開く日（openDate）に置く
import type { BucketItem, BucketTarget, LegacyItem } from "./models";
import type { Person } from "./timeline";

export type FutureEntry = {
  kind: "bucket" | "letter";
  id: string;
  /** YYYY-MM-DD。無いものは「いつか」 */
  date?: string;
  title: string;
  people: string[];
  /** 「〇〇が10歳になるまでに」など */
  note?: string;
  item: BucketItem | LegacyItem;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** その人が age 歳になる日（誕生日が分からなければ undefined） */
export const ageDate = (personId: string, age: number, people: Person[]): string | undefined => {
  const birth = people.find((p) => p.id === personId)?.birthDate?.slice(0, 10);
  if (!birth || !DATE_RE.test(birth)) return undefined;
  const [y, m, d] = birth.split("-").map(Number);
  const year = y + age;
  const last = new Date(year, m, 0).getDate();
  return `${year}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

/** やりたいことの日付：「〇歳までに」→誕生日から、無ければ期限 */
export const bucketDate = (item: Pick<BucketItem, "target" | "deadline">, people: Person[]): string | undefined => {
  if (item.target) {
    const d = ageDate(item.target.person, item.target.age, people);
    if (d) return d;
  }
  return item.deadline && DATE_RE.test(item.deadline) ? item.deadline : undefined;
};

export const targetLabel = (target: BucketTarget, people: Person[]): string => {
  const name = target.person === "self" ? "自分" : people.find((p) => p.id === target.person)?.name ?? "（一覧にない人）";
  return `${name}が${target.age}歳になるまでに`;
};

/** 今いくつか（誕生日が分からなければ null） */
export const ageOn = (birthDate: string | undefined, date: string): number | null => {
  if (!birthDate || !DATE_RE.test(birthDate.slice(0, 10))) return null;
  const b = birthDate.slice(0, 10);
  let age = Number(date.slice(0, 4)) - Number(b.slice(0, 4));
  if (date.slice(5, 10) < b.slice(5, 10)) age -= 1;
  return age;
};

/** やりたいこと1つを年表の1行に */
export const bucketEntry = (b: BucketItem, people: Person[]): FutureEntry => ({
  kind: "bucket",
  id: `bucket-${b.id}`,
  date: bucketDate(b, people),
  title: b.title,
  people: b.people ?? [],
  note: b.target ? targetLabel(b.target, people) : undefined,
  item: b,
});

/** 達成したものを、達成した日の新しい順に。日がわからないものは最後に（足した順の新しいものから） */
export const newestDone = (buckets: BucketItem[]): BucketItem[] =>
  buckets.filter((b) => b.status === "done").sort((a, b) => (b.doneDate ?? "").localeCompare(a.doneDate ?? "") || b.createdAt - a.createdAt);

/** 未来の年表（まだのやりたいことと、これから開く手紙。日付の近い順、そのあと「いつか」） */
export const buildFuture = (buckets: BucketItem[], letters: LegacyItem[], people: Person[], today: string): FutureEntry[] => {
  const list = buckets.filter((b) => b.status !== "done").map((b) => bucketEntry(b, people));
  for (const l of letters) {
    if (!l.openDate || !DATE_RE.test(l.openDate) || l.openDate < today) continue;
    list.push({ kind: "letter", id: `letter-${l.id}`, date: l.openDate, title: l.title, people: l.forPeople ?? [], item: l });
  }
  const order = (e: FutureEntry): string => e.date ?? "9999-99-99";
  return list.sort((a, b) => order(a).localeCompare(order(b)) || a.title.localeCompare(b.title));
};

/** 期限を過ぎた「やりたいこと」か */
export const isOverdue = (e: FutureEntry, today: string): boolean => e.kind === "bucket" && Boolean(e.date) && e.date! < today;

/** その人に関係するか（だれとも決めていないものは全員に出す） */
export const isFutureFor = (e: FutureEntry, personId: string): boolean => e.people.length === 0 || e.people.includes(personId);
