// src/domain/moneyBank.ts — 銀行口座の残高を、明細の出入りから出す（2026-12-26 本人「株と投資信託除けば、口座の残高なら出来る？」）
//
//   * 本人が「この日の終わりの残高」を口座ごとに1回だけ入れる（Anchor）。そこから明細を足し引きして、前とあとの残高を出す
//   * 振替や計算対象外の行（skip）も残高は動かすので、ぜんぶ数える
//   * 入れ直したら、その日からは新しい残高に合わせる。前の分は、前に入れた残高のまま
//   * 明細のある日より前は出さない。さかのぼってマイナスになったら、そこから前は明細が足りないとみて出さない
//   * 株や投資信託は値動きが明細に無いので、ここでは出せない（全体の推移は moneyBalance.ts の CSV）
//   * 実データで試すと、証券口座に置いた現金を除けば円単位で合った。マネフォの「預金・現金」は証券口座の現金も入るので、くらべても合わない
import { toDate, type MoneyRow } from "./money";
import type { Spot } from "./moneyBalance";

export interface Anchor {
  /** YYYY-MM-DD。この日の終わりの残高 */
  date: string;
  balance: number;
}
/** 口座の名前 → 入れた残高（古い順、1日1つ） */
export type Anchors = Record<string, Anchor[]>;
export const NO_ANCHORS: Anchors = {};

const byDate = (a: { date: string }, b: { date: string }): number => a.date.localeCompare(b.date);

export const normalizeAnchors = (raw: unknown): Anchors => {
  const out: Anchors = {};
  for (const [bank, list] of Object.entries((raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>)) {
    const seen = new Map<string, Anchor>();
    for (const x of Array.isArray(list) ? (list as unknown[]) : []) {
      const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
      const date = typeof r.date === "string" ? toDate(r.date) : null;
      if (date && typeof r.balance === "number" && Number.isFinite(r.balance)) seen.set(date, { date, balance: r.balance });
    }
    if (bank && seen.size > 0) out[bank] = [...seen.values()].sort(byDate);
  }
  return out;
};
/** 残高を入れる（同じ日は上書き） */
export const setAnchor = (all: Anchors, bank: string, anchor: Anchor): Anchors => ({ ...all, [bank]: [...(all[bank] ?? []).filter((a) => a.date !== anchor.date), anchor].sort(byDate) });
export const dropAnchor = (all: Anchors, bank: string, date: string): Anchors => {
  const { [bank]: list = [], ...rest } = all;
  const left = list.filter((a) => a.date !== date);
  return left.length > 0 ? { ...rest, [bank]: left } : rest;
};

/* ------------------------------------------------------------ どの口座か */

const BANK_NAME = /銀行|バンク|bank|信金|信用金庫|信用組合|信組|労金|労働金庫|農協|漁協|JA|ゆうちょ|郵便/i;
const DAY = 86_400_000;
const shift = (date: string, n: number): string => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

export interface BankAccount {
  bank: string;
  first: string;
  last: string;
  /** 名前が銀行らしくて、この1年に動きがある（カードや店は、最初は見せない） */
  likely: boolean;
}
export const bankAccounts = (rows: MoneyRow[]): BankAccount[] => {
  const by = new Map<string, BankAccount>();
  let newest = "";
  for (const r of rows) {
    if (r.date > newest) newest = r.date;
    if (!r.bank) continue;
    const a = by.get(r.bank);
    if (!a) by.set(r.bank, { bank: r.bank, first: r.date, last: r.date, likely: false });
    else {
      if (r.date < a.first) a.first = r.date;
      if (r.date > a.last) a.last = r.date;
    }
  }
  return [...by.values()].map((a) => ({ ...a, likely: BANK_NAME.test(a.bank) && a.last >= shift(newest, -366) })).sort((a, b) => b.last.localeCompare(a.last) || a.bank.localeCompare(b.bank));
};

/* ------------------------------------------------------------ 残高を出す */

export interface BankLine {
  /** 1日1つ、古い順 */
  spots: Spot[];
  /** ここから前はマイナスになるので出していない */
  cut: string | null;
}
/** 1つの口座の、毎日の終わりの残高。until は明細がある最後の日（口座に動きが無い日もそこまでのばす） */
export const bankLine = (rows: MoneyRow[], bank: string, anchors: Anchor[], until: string): BankLine => {
  const mine = rows.filter((r) => r.bank === bank);
  if (mine.length === 0 || anchors.length === 0) return { spots: [], cut: null };
  const move = new Map<string, number>();
  for (const r of mine) move.set(r.date, (move.get(r.date) ?? 0) + r.amount);
  const first = [...move.keys()].reduce((a, b) => (a < b ? a : b));
  const end = [until, anchors[anchors.length - 1].date, first].reduce((a, b) => (a > b ? a : b));
  // 明細を積み上げてから、入れた残高に高さを合わせる
  const sums: Spot[] = [];
  let sum = 0;
  for (let d = first; d <= end; d = shift(d, 1)) {
    sum += move.get(d) ?? 0;
    sums.push({ date: d, value: sum });
  }
  const sumAt = (date: string): number => sums[Math.min(sums.length - 1, Math.round((Date.parse(date) - Date.parse(first)) / DAY))]?.value ?? 0;
  const base = anchors.map((a) => a.balance - (a.date < first ? 0 : sumAt(a.date)));
  let i = 0;
  const all = sums.map((s): Spot => {
    while (i + 1 < anchors.length && anchors[i + 1].date <= s.date) i++;
    return { date: s.date, value: s.value + base[i] };
  });
  const minus = all.reduce((k, s, n) => (s.value < 0 && s.date < anchors[0].date ? n : k), -1);
  return { spots: all.slice(minus + 1), cut: minus < 0 ? null : (all[minus + 1]?.date ?? null) };
};

/** 足した残高。ぜんぶの口座がそろっている期間だけ */
export const bankTotal = (lines: Spot[][]): Spot[] => {
  const list = lines.filter((l) => l.length > 0);
  if (list.length === 0) return [];
  const maps = list.slice(1).map((l) => new Map(l.map((s) => [s.date, s.value])));
  return list[0].flatMap((s) => (maps.every((m) => m.has(s.date)) ? [{ date: s.date, value: maps.reduce((a, m) => a + (m.get(s.date) ?? 0), s.value) }] : []));
};

export interface BankBook {
  total: Spot[];
  items: Array<{ name: string; spots: Spot[]; cut: string | null }>;
}
export const NO_BOOK: BankBook = { total: [], items: [] };
/** 残高を入れた口座ぜんぶ */
export const bankBook = (rows: MoneyRow[], anchors: Anchors): BankBook => {
  if (Object.keys(anchors).length === 0 || rows.length === 0) return NO_BOOK;
  // 残高を入れた日は口座ごとに違うので、線の終わりは明細の最後の日と、いちばん新しく入れた日にそろえる
  const until = [...rows.map((r) => r.date), ...Object.values(anchors).flatMap((l) => l.map((a) => a.date))].reduce((a, b) => (a > b ? a : b));
  const items = Object.keys(anchors)
    .map((name) => ({ name, ...bankLine(rows, name, anchors[name], until) }))
    .filter((x) => x.spots.length > 0);
  return { total: bankTotal(items.map((x) => x.spots)), items };
};
