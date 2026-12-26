// src/domain/moneyInsight.ts — 家計の見せ方（2026-12-26 本人が「全部やってみて、要らないのは消す」と決めた6つの計算）
//   1 合計を分ける（毎月決まって出る・ふだん・特別）と差し引き  2 去年とくらべる  3 毎月決まって出るお金の一覧
//   4 項目の中（店ごと）  5 できごとの合計  6 1年のまとめ
// 渡すのは「計算対象」の明細だけ（counted）。1つずつ外せるように、画面は components/money/ の別のファイルに分けてある。
import { DEFAULT_START_YEAR, NO_CATEGORY, bigSpends, isShopSite, monthKey, sortMoney, yearOf, type MoneyRow, type NamedSum } from "./money";

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const DAY = 86_400_000;
const gapDays = (a: string, b: string): number => (Date.parse(b) - Date.parse(a)) / DAY;
const monthNo = (r: { date: string }): number => yearOf(r) * 12 + Number(r.date.slice(5, 7));
const median = (list: number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const push = <K, V>(m: Map<K, V[]>, k: K, v: V): void => {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
};

/* ------------------------------------------------------------ 本人がつけた印（設定 moneyMarks） */

export type Part = "fixed" | "usual" | "special";
export const PART_LABEL: Record<Part, string> = { fixed: "毎月決まって出るお金", usual: "ふだんのお金", special: "特別な出費" };

export interface MoneyMarks {
  /** 明細1件ごと：自動の分け方を直したもの */
  rows: Record<string, "usual" | "special">;
  /** 相手の名前ごと：毎月決まって出るお金に入れる・外す */
  names: Record<string, "fixed" | "loose">;
}
export const NO_MARKS: MoneyMarks = { rows: {}, names: {} };
export const normalizeMarks = (raw: unknown): MoneyMarks => {
  const pick = <T extends string>(v: unknown, ok: readonly T[]): Record<string, T> =>
    Object.fromEntries(Object.entries(obj(v)).filter((e): e is [string, T] => ok.includes(e[1] as T)));
  return { rows: pick(obj(raw).rows, ["usual", "special"]), names: pick(obj(raw).names, ["fixed", "loose"]) };
};

/** 同じ相手かどうかを見る名前。明細の名前には月や番号が混ざるので、数字と空白は見ない */
export const nameKey = (name: string): string => name.normalize("NFKC").toLowerCase().replace(/[\s\d]+/g, "") || name;

/** 明細1件の分け方を直す。「毎月決まって出る」は、その相手の明細ぜんぶ */
export const setPart = (marks: MoneyMarks, row: MoneyRow, part: Part): MoneyMarks => {
  const key = nameKey(row.name);
  const rows = { ...marks.rows };
  const names = { ...marks.names };
  if (part === "fixed") {
    delete rows[row.id];
    names[key] = "fixed";
  } else {
    rows[row.id] = part;
  }
  return { rows, names };
};
/** 「毎月決まって出るお金」の一覧から外す（その相手の明細ぜんぶ） */
export const dropFixed = (marks: MoneyMarks, key: string): MoneyMarks => ({ ...marks, names: { ...marks.names, [key]: "loose" } });

/* ------------------------------------------------------------ 3 毎月決まって出るお金 */

export interface FixedCost {
  key: string;
  name: string;
  cat: string;
  /** 古い順 */
  rows: MoneyRow[];
  /** だいたい何日に出るか */
  day: number;
  /** 1か月分。毎回変わるものは最近6回の平均 */
  amount: number;
  average: boolean;
  /** 1年以内の値上がり・値下がり */
  change?: { month: string; diff: number };
  last: string;
  /** まだ続いているか（最後から45日以内） */
  active: boolean;
}

const usualDay = (rows: MoneyRow[]): { day: number; share: number } => {
  const days = rows.map((r) => Number(r.date.slice(8, 10)));
  let best = { day: days[0] ?? 1, share: 0 };
  for (let d = 1; d <= 31; d++) {
    const share = days.filter((x) => Math.min(Math.abs(x - d), 31 - Math.abs(x - d)) <= 4).length / days.length;
    if (share > best.share || (share === best.share && days.filter((x) => x === d).length > days.filter((x) => x === best.day).length)) best = { day: d, share };
  }
  return best;
};

/** 同じ相手から、ほぼ毎月1回、同じころに出ているか */
const looksMonthly = (rows: MoneyRow[]): boolean => {
  const months = new Set(rows.map(monthNo));
  const n = months.size;
  if (n < 3 || rows.length / n > 1.25) return false;
  if (n / (Math.max(...months) - Math.min(...months) + 1) < 0.7) return false;
  const amounts = rows.map((r) => -r.amount);
  const mid = median(amounts);
  const within = (ratio: number): number => amounts.filter((a) => Math.abs(a - mid) <= mid * ratio).length / amounts.length;
  const { share } = usualDay(rows);
  // 3回だけのうちは、日も金額もそろっているものだけ
  return n === 3 ? share >= 0.99 && within(0.1) >= 0.99 : share >= 0.7 && within(1) >= 0.8;
};

const amountOf = (rows: MoneyRow[], latest: string): Pick<FixedCost, "amount" | "average" | "change"> => {
  const a = rows.map((r) => -r.amount);
  const last3 = a.slice(-3);
  if (!last3.some((v, i) => last3.indexOf(v) !== i)) {
    const recent = a.slice(-6);
    return { amount: Math.round(recent.reduce((n, v) => n + v, 0) / recent.length), average: recent.some((v) => v !== recent[0]) };
  }
  const now = a[a.length - 1];
  let i = a.length - 1;
  while (i > 0 && a[i - 1] === now) i--;
  // 前も同じ額で続いていたときだけ、値段が変わったと見る
  const changed = a.length - i >= 2 && i >= 2 && a[i - 1] === a[i - 2] && gapDays(rows[i].date, latest) <= 365;
  return { amount: now, average: false, ...(changed ? { change: { month: monthKey(rows[i]), diff: now - a[i - 1] } } : {}) };
};

const ACTIVE_DAYS = 45;
const GONE_DAYS = 400;

/** 毎月決まって出るお金（続いているものを大きい順に、そのあとに止まったもの） */
export const findFixed = (rows: MoneyRow[], marks: MoneyMarks = NO_MARKS): FixedCost[] => {
  const latest = rows.reduce((d, r) => (r.date > d ? r.date : d), "");
  const groups = new Map<string, MoneyRow[]>();
  for (const r of rows) if (r.amount < 0) push(groups, nameKey(r.name), r);
  const out: FixedCost[] = [];
  for (const [key, all] of groups) {
    if (marks.names[key] === "loose") continue;
    const list = all.filter((r) => !marks.rows[r.id]).sort((a, b) => a.date.localeCompare(b.date));
    if (list.length === 0 || (marks.names[key] !== "fixed" && !looksMonthly(list))) continue;
    const last = list[list.length - 1];
    out.push({ key, name: last.name, cat: last.cat, rows: list, day: usualDay(list).day, ...amountOf(list, latest), last: last.date, active: gapDays(last.date, latest) <= ACTIVE_DAYS });
  }
  return out.filter((f) => f.active || gapDays(f.last, latest) <= GONE_DAYS).sort((a, b) => Number(b.active) - Number(a.active) || b.amount - a.amount);
};

export interface YearlyCost {
  key: string;
  name: string;
  row: MoneyRow;
}
/** 年に1回くらいのもの：同じ相手・近い金額が、だいたい1年あけて出ている */
export const findYearly = (rows: MoneyRow[], fixed: FixedCost[]): YearlyCost[] => {
  const skip = new Set(fixed.map((f) => f.key));
  const groups = new Map<string, MoneyRow[]>();
  for (const r of rows) if (r.amount < 0) push(groups, nameKey(r.name), r);
  const out: YearlyCost[] = [];
  for (const [key, all] of groups) {
    if (skip.has(key) || all.length < 2 || all.length > 3) continue;
    const list = [...all].sort((a, b) => a.date.localeCompare(b.date));
    const pairs = list.slice(1).map((r, i) => [list[i], r] as const);
    if (pairs.every(([a, b]) => gapDays(a.date, b.date) >= 335 && gapDays(a.date, b.date) <= 395 && Math.abs(a.amount - b.amount) <= Math.abs(a.amount) * 0.35)) {
      const row = list[list.length - 1];
      out.push({ key, name: row.name, row });
    }
  }
  return out.sort((a, b) => a.row.amount - b.row.amount);
};

/* ------------------------------------------------------------ 1 合計を分ける・差し引き */

/** 決まって出るお金でなく、この金額より大きければ特別な出費 */
export const SPECIAL_FROM = 30_000;
const MF_SPECIAL = "特別な支出";
/** 引き出しや、ほかのカードの引き落とし。まとまった額でも、ふだん使うお金 */
const CASH = "現金・カード";

export type PartOf = (r: MoneyRow) => Part;
export const partReader = (fixed: FixedCost[], marks: MoneyMarks): PartOf => {
  const ids = new Set(fixed.flatMap((f) => f.rows.map((r) => r.id)));
  return (r) => {
    if (marks.rows[r.id]) return marks.rows[r.id];
    if (ids.has(r.id)) return "fixed";
    return r.cat === MF_SPECIAL || (r.cat !== CASH && -r.amount >= SPECIAL_FROM) ? "special" : "usual";
  };
};

export interface Parts {
  fixed: number;
  usual: number;
  special: number;
  in: number;
}
export const outOf = (p: Parts): number => p.fixed + p.usual + p.special;
/** 差し引き（入った − 使った） */
export const netOf = (p: Parts): number => p.in - outOf(p);
export const partsOf = (rows: MoneyRow[], part: PartOf): Parts => {
  const p: Parts = { fixed: 0, usual: 0, special: 0, in: 0 };
  for (const r of rows) {
    if (r.amount >= 0) p.in += r.amount;
    else p[part(r)] -= r.amount;
  }
  return p;
};
export const monthlyParts = (rows: MoneyRow[], part: PartOf): Parts[] => {
  const by = Array.from({ length: 12 }, (): MoneyRow[] => []);
  for (const r of rows) by[Number(r.date.slice(5, 7)) - 1].push(r);
  return by.map((list) => partsOf(list, part));
};

/** ふだんのお金は月にどれくらいか。途中の月（最後の明細の月が今月のとき）は数えない */
export const usualPerMonth = (months: Parts[], unfinished: number | null): number | null => {
  const full = months.filter((m, i) => i + 1 !== unfinished && outOf(m) > 0).map((m) => m.usual);
  return full.length >= 2 ? Math.round(full.reduce((n, v) => n + v, 0) / full.length) : null;
};

/* ------------------------------------------------------------ 2 去年とくらべる */

/** 前の年の、同じ月日まで（年の途中でもくらべられるように） */
export const samePeriod = (prev: MoneyRow[], until: string | null): MoneyRow[] => (until ? prev.filter((r) => r.date.slice(5) <= until.slice(5)) : prev);

export interface Compared extends NamedSum {
  prev: number;
}
export type Direction = "out" | "in";
/** 項目：使ったお金は大項目、入ったお金は中項目（給与・ポイントなど） */
export const itemOf = (r: MoneyRow): string => (r.amount < 0 ? r.cat : (r.sub ?? r.cat));
export const isItem = (r: MoneyRow, item: string, dir: Direction): boolean => (dir === "out" ? r.amount < 0 : r.amount > 0) && itemOf(r) === item;
export const compareItems = (now: MoneyRow[], prev: MoneyRow[], dir: Direction): Compared[] => {
  const m = new Map<string, Compared>();
  const add = (list: MoneyRow[], k: "value" | "prev"): void => {
    for (const r of list) {
      if (dir === "out" ? r.amount >= 0 : r.amount <= 0) continue;
      const c = m.get(itemOf(r)) ?? { name: itemOf(r), value: 0, prev: 0 };
      c[k] += Math.abs(r.amount);
      m.set(c.name, c);
    }
  };
  add(now, "value");
  add(prev, "prev");
  return [...m.values()].sort((a, b) => b.value - a.value || b.prev - a.prev);
};
export const byGap = (list: Compared[]): Compared[] => [...list].sort((a, b) => Math.abs(b.value - b.prev) - Math.abs(a.value - a.prev));
export const uncategorized = (rows: MoneyRow[]): number => rows.filter((r) => r.amount < 0 && r.cat === NO_CATEGORY).length;

/* ------------------------------------------------------------ 4 項目の中 */

export interface Shop extends NamedSum {
  count: number;
}
/** 店ごと。通販サイトの明細は品名なので、サイトの名前でまとめる */
export const byShop = (rows: MoneyRow[]): Shop[] => {
  const m = new Map<string, Shop>();
  for (const r of rows) {
    const site = isShopSite(r.bank);
    const key = site ? r.bank : nameKey(r.name);
    const s = m.get(key) ?? { name: site ? r.bank : r.name, value: 0, count: 0 };
    s.value += Math.abs(r.amount);
    s.count += 1;
    m.set(key, s);
  }
  return [...m.values()].sort((a, b) => b.value - a.value);
};

/* ------------------------------------------------------------ 5 できごとの合計（設定 moneyEvents） */

export interface MoneyEvent {
  id: string;
  title: string;
  from: string;
  to: string;
  /** 本人が選んだ明細 */
  ids: string[];
}
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const normalizeEvents = (raw: unknown): MoneyEvent[] =>
  (Array.isArray(raw) ? raw : [])
    .map(obj)
    .filter((e) => typeof e.id === "string" && e.id !== "" && isDate(e.from) && isDate(e.to))
    .map((e) => ({
      id: String(e.id),
      title: typeof e.title === "string" && e.title ? e.title : "できごと",
      from: String(e.from),
      to: String(e.to),
      ids: (Array.isArray(e.ids) ? e.ids : []).filter((x): x is string => typeof x === "string"),
    }))
    .sort((a, b) => b.from.localeCompare(a.from));

const shift = (date: string, days: number): string => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
/** 選ぶ候補。カードは使った日より遅れて記録されることがあるので、少しあとの分まで出す。early は先に予約した分も探すとき */
export const eventCandidates = (rows: MoneyRow[], from: string, to: string, early: boolean): MoneyRow[] => {
  const [a, b] = [shift(from, early ? -60 : -1), shift(to, 14)];
  return sortMoney(rows.filter((r) => r.date >= a && r.date <= b)).reverse();
};
/** はじめに選んでおくもの：その日にちに入っている、決まって出るお金でない出費 */
export const eventDefaults = (rows: MoneyRow[], from: string, to: string, part: PartOf): string[] =>
  rows.filter((r) => r.amount < 0 && r.date >= from && r.date <= to && part(r) !== "fixed").map((r) => r.id);

/* ------------------------------------------------------------ 6 1年のまとめ（年表に出す年は設定 moneyOnTimeline） */

export const normalizeYears = (raw: unknown): number[] => (Array.isArray(raw) ? [...new Set(raw.filter((y): y is number => Number.isInteger(y) && y >= 1990 && y <= 2200))].sort((a, b) => b - a) : []);

export interface YearSummary {
  parts: Parts;
  prev: Parts | null;
  big: MoneyRow[];
  shops: Shop[];
  up: Compared[];
  down: Compared[];
}
export const summarize = (now: MoneyRow[], prev: MoneyRow[] | null, part: PartOf): YearSummary => {
  const gaps = prev ? byGap(compareItems(now, prev, "out")).filter((c) => c.name !== NO_CATEGORY && c.value !== c.prev) : [];
  return {
    parts: partsOf(now, part),
    prev: prev ? partsOf(prev, part) : null,
    big: bigSpends(now.filter((r) => r.amount < 0 && part(r) !== "fixed"), 3),
    shops: byShop(now.filter((r) => r.amount < 0 && part(r) !== "fixed")).filter((s) => s.count > 1).sort((a, b) => b.count - a.count).slice(0, 5),
    up: gaps.filter((c) => c.value > c.prev).slice(0, 3),
    down: gaps.filter((c) => c.value < c.prev).slice(0, 3),
  };
};

/** 家計簿として見る年の、計算対象の明細 */
export const bookRows = (rows: MoneyRow[], start: number = DEFAULT_START_YEAR): MoneyRow[] => rows.filter((r) => !r.skip && yearOf(r) >= start);
