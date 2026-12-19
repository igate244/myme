// src/domain/future.ts — これから（家族の未来年表）を組み立てる（テスト済みの純粋関数）
//
// 2026-12-19「仕組み3」：やりたいこと・手紙・誕生日を、年表の未来側に日付で並べる。
//   * やりたいこと：「〇〇が〇歳までに」なら誕生日から日付を出す。期限だけならその日。どちらも無ければ「いつか」
//   * 手紙：開く日（openDate）に置く
//   * 誕生日・毎年の日：これから1年ぶん
//   * 自分の説明書の見直し：最後に見直した日から半年後
import type { AnnualEvent, BucketItem, BucketTarget, LegacyItem } from "./models";
import { upcomingEvents, type Person } from "./timeline";

export type FutureEntry = {
  kind: "bucket" | "letter" | "birthday" | "annual" | "review";
  id: string;
  /** YYYY-MM-DD。無いものは「いつか」 */
  date?: string;
  title: string;
  people: string[];
  /** 「色葉が10歳になるまでに」「8歳になる」など */
  note?: string;
  item?: BucketItem | LegacyItem;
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

/** 半年後（見直しの目安） */
export const addMonths = (date: string, months: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  const base = new Date(y, m - 1 + months, 1);
  const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

export const REVIEW_MONTHS = 6;

export type FutureInput = {
  buckets: BucketItem[];
  letters: LegacyItem[];
  people: Person[];
  annual: AnnualEvent[];
  today: string;
  /** 自分の説明書を最後に見直した日（無ければ今日を見直し日として出す） */
  reviewedAt?: string;
};

/** 未来の年表（日付の近い順、そのあと「いつか」） */
export const buildFuture = ({ buckets, letters, people, annual, today, reviewedAt }: FutureInput): FutureEntry[] => {
  const list: FutureEntry[] = [];
  for (const b of buckets) {
    if (b.status === "done") continue;
    const date = bucketDate(b, people);
    list.push({
      kind: "bucket",
      id: `bucket-${b.id}`,
      date,
      title: b.title,
      people: b.people ?? [],
      note: b.target ? targetLabel(b.target, people) : undefined,
      item: b,
    });
  }
  for (const l of letters) {
    if (!l.openDate || !DATE_RE.test(l.openDate) || l.openDate < today) continue;
    list.push({ kind: "letter", id: `letter-${l.id}`, date: l.openDate, title: l.title, people: l.forPeople ?? [], item: l });
  }
  for (const u of upcomingEvents(people, annual, today, 366)) {
    list.push({
      kind: u.kind,
      id: u.id,
      date: u.date,
      title: u.label,
      people: u.people,
      note: u.count !== null ? (u.kind === "birthday" ? `${u.count}歳になる` : `${u.count}年目`) : undefined,
    });
  }
  const reviewDate = reviewedAt && DATE_RE.test(reviewedAt) ? addMonths(reviewedAt, REVIEW_MONTHS) : today;
  list.push({ kind: "review", id: "review", date: reviewDate < today ? today : reviewDate, title: "自分の説明書を見直す日", people: ["self"] });

  const order = (e: FutureEntry): string => e.date ?? "9999-99-99";
  return list.sort((a, b) => order(a).localeCompare(order(b)) || a.title.localeCompare(b.title));
};

/** 期限を過ぎた「やりたいこと」か */
export const isOverdue = (e: FutureEntry, today: string): boolean => e.kind === "bucket" && Boolean(e.date) && e.date! < today;

/** 未来の年表を「期限を過ぎた・今年・来年…・いつか」にまとめる */
export const groupFuture = (entries: FutureEntry[], today: string): Array<{ key: string; label: string; entries: FutureEntry[] }> => {
  const year = today.slice(0, 4);
  const map = new Map<string, FutureEntry[]>();
  for (const e of entries) {
    const key = !e.date ? "someday" : e.date < today ? "overdue" : e.date.slice(0, 4);
    map.set(key, [...(map.get(key) ?? []), e]);
  }
  const rank = (k: string): string => (k === "overdue" ? "0" : k === "someday" ? "9" : `1${k}`);
  return [...map.entries()]
    .sort((a, b) => rank(a[0]).localeCompare(rank(b[0])))
    .map(([key, list]) => ({
      key,
      label: key === "overdue" ? "期限を過ぎた" : key === "someday" ? "いつか" : key === year ? `今年（${key}）` : `${key}年`,
      entries: list,
    }));
};

/** その人に関係するか（だれとも決めていないものは全員に出す） */
export const isFutureFor = (e: FutureEntry, personId: string): boolean => e.people.length === 0 || e.people.includes(personId);
