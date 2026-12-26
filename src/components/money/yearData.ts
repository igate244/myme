// src/components/money/yearData.ts — 1年分の明細を、画面に出す形にする（最初の画面の「◯年の出入り」と、年の画面で同じものを使う）
import { accountsOf, counted, monthlyFlow, yearOf, type Account, type Flow, type MoneyRow } from "../../domain/money";
import { monthlyParts, samePeriod, usualPerMonth, type PartOf, type Parts } from "../../domain/moneyInsight";

export interface YearData {
  year: number;
  /** 家計簿として見る年か（つける前の年は、口座ごとの出入りだけ） */
  book: boolean;
  accounts: Account[];
  account: Account | undefined;
  /** 数える明細（つける前の年は、選んでいる口座の分） */
  rows: MoneyRow[];
  months: Flow[];
  parts: Parts[];
  /** くらべる去年の明細（年の途中なら同じ月日まで。くらべられないときは null） */
  prev: MoneyRow[] | null;
  /** 明細がある最後の日 */
  latest: string;
  /** 今年の途中か */
  now: boolean;
  /** 途中の月（平均に入れない） */
  unfinished: number | null;
  usual: number | null;
}

export const readYear = (o: { rows: MoneyRow[]; books: MoneyRow[]; year: number; start: number; part: PartOf; bank: string | null; today: string }): YearData => {
  const inYear = o.rows.filter((r) => yearOf(r) === o.year);
  const book = o.year >= o.start;
  // つける前の年は口座を1つ選んで見る（口座どうしの振替があるので、足し合わせない）
  const accounts = book ? [] : accountsOf(inYear);
  const account = accounts.find((a) => a.bank === o.bank) ?? accounts[0];
  const rows = book ? counted(inYear) : (account?.rows ?? []);
  const latest = inYear.reduce((d, r) => (r.date > d ? r.date : d), "");
  const now = o.today.startsWith(String(o.year));
  const before = book && o.year - 1 >= o.start ? o.books.filter((r) => yearOf(r) === o.year - 1) : [];
  const unfinished = now && latest ? Number(latest.slice(5, 7)) : null;
  const parts = book ? monthlyParts(rows, o.part) : [];
  return {
    year: o.year,
    book,
    accounts,
    account,
    rows,
    months: monthlyFlow(rows),
    parts,
    prev: before.length > 0 ? samePeriod(before, now ? latest : null) : null,
    latest,
    now,
    unfinished,
    usual: book ? usualPerMonth(parts, unfinished) : null,
  };
};
