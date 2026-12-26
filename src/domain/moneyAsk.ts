// src/domain/moneyAsk.ts — AIに聞くときに渡す、お金の記録（2026-12-26 本人「明細も入れて」）
//
//   * 合計・平均・去年との差は、ぜんぶここ（アプリ）で計算して渡す。AIには足し算をさせない
//     AIが明細を選んで合わせたいときは [[合計1]] と書かせ、選んだ明細の番号からアプリが足して入れる（settleMoney）
//   * 数字は「資産」の画面と同じ決まり（計算対象だけ・家計簿として見る年・分け方・去年は同じ月日まで）で出す
//   * 出費と収入は並べるだけで、差し引きは出さない（本人の決まり）
//   * カードの明細は使った日とずれて記録される。日記と日にちで結びつけるときは、その前後まで見せて、そう断らせる
//   * 店の名前と日付は渡す。口座やカードの番号のような長い数字は消す
import { clip, flat, inSpan, noNumbers, shiftDay, spanText, type AskRecords, type Span } from "./askRecords";
import { accountsOf, bigSpends, findDoubles, flowOf, isShopSite, monthKey, sortMoney, yearOf, yen, type MoneyRow } from "./money";
import { changeSince, monthEnds, series, type Spot } from "./moneyBalance";
import { bankBook, type BankBook } from "./moneyBank";
import {
  bookRows, byGap, byShop, compareItems, eventCandidates, eventDefaults, findFixed, findYearly, itemOf, outOf, partReader, partsOf, PART_LABEL, uncategorized,
  type FixedCost, type PartOf, type Parts,
} from "./moneyInsight";

export interface MoneyView {
  records: AskRecords;
  /** 家計簿として見る年の、計算対象の明細 */
  books: MoneyRow[];
  fixed: FixedCost[];
  part: PartOf;
  bank: BankBook;
  /** 株なども入れた残高 */
  all: Spot[];
  first: string;
  latest: string;
  any: boolean;
}

export const openMoney = (records: AskRecords): MoneyView => {
  const { money, moneyStart, moneyMarks, banks, balance } = records;
  const books = bookRows(money, moneyStart);
  const fixed = findFixed(books, moneyMarks);
  const dates = money.map((r) => r.date).sort();
  const all = series(balance, null);
  return { records, books, fixed, part: partReader(fixed, moneyMarks), bank: bankBook(money, banks), all, first: dates[0] ?? "", latest: dates.at(-1) ?? "", any: money.length > 0 || all.length > 0 };
};

const gap = (n: number): string => `${n > 0 ? "＋" : n < 0 ? "−" : "±"}${yen(Math.abs(n))}円`;
const label = (r: MoneyRow): string => clip(noNumbers(isShopSite(r.bank) ? `[${r.bank}] ${r.name}` : r.name), 40);
const partsText = (p: Parts): string => `出費 ${yen(outOf(p))}円（${PART_LABEL.fixed} ${yen(p.fixed)}円／${PART_LABEL.usual} ${yen(p.usual)}円／${PART_LABEL.special} ${yen(p.special)}円）、収入 ${yen(p.in)}円`;
/** 今年の途中なら、明細がある最後の日まで（画面の「去年の同じ時期」と同じ数え方） */
const cut = (v: MoneyView, s: Span): Span => (v.latest && v.latest.slice(0, 4) === v.records.today.slice(0, 4) && s.to > v.latest && s.from <= v.latest ? { ...s, to: v.latest } : s);
const yearBefore = (s: Span): Span => {
  const back = (d: string): string => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
  return { from: back(s.from), to: back(s.to) };
};
const spanDays = (s: Span): number => (Date.parse(s.to) - Date.parse(s.from)) / 86_400_000 + 1;
/** 途中の月（平均に入れない） */
const unfinished = (v: MoneyView): string | null => (v.latest.slice(0, 4) === v.records.today.slice(0, 4) ? v.latest.slice(0, 7) : null);

/* ------------------------------------------------------------ 毎回渡す要約 */

const balanceLine = (name: string, list: Spot[]): string => {
  const now = list.at(-1);
  if (!now) return "";
  const diff = ([["1か月前", 1], ["1年前", 12]] as const).flatMap(([n, m]) => {
    const d = changeSince(list, m);
    return d ? [`${n}（${d.from}）から ${gap(d.diff)}`] : [];
  });
  return `- ${name}：${yen(now.value)}円（${now.date}）${diff.length ? `、${diff.join("、")}` : ""}`;
};
const bankName = (name: string): string => clip(noNumbers(name), 24);

export const moneyOverview = (v: MoneyView): string[] => {
  const out: string[] = [];
  if (v.latest) {
    out.push(`- 明細があるのは ${v.first} 〜 ${v.latest}。家計簿として見るのは${v.records.moneyStart}年から（それより前は口座の一部の出入りだけ）`);
    for (const y of [...new Set(v.books.map(yearOf))].sort((a, b) => b - a)) {
      const now = v.latest.startsWith(String(y)) && v.records.today.startsWith(String(y));
      out.push(`- ${y}年${now ? `（${v.latest.slice(5).replace("-", "/")}まで）` : ""}：${partsText(partsOf(v.books.filter((r) => yearOf(r) === y), v.part))}`);
    }
    const active = v.fixed.filter((f) => f.active);
    if (active.length) out.push(`- いま${PART_LABEL.fixed}：1か月 ${yen(active.reduce((n, f) => n + f.amount, 0))}円（${active.length}件）`);
    const ids = new Map(v.books.map((r) => [r.id, r]));
    for (const e of v.records.moneyEvents.slice(0, 20)) out.push(`- できごとの合計（本人が明細を選んだもの）「${clip(e.title, 30)}」${spanText(e)}：${yen(flowOf(e.ids.flatMap((id) => ids.get(id) ?? [])).out)}円`);
  }
  out.push(balanceLine("銀行の残高（株や投資信託は入っていない）", v.bank.total), balanceLine("株なども入れた残高（ローンなどの借りているお金は引いていない）", v.all));
  return out.filter(Boolean);
};

/** 軽いモデルが選ぶための目次：項目と店の名前 */
export const moneyCatalog = (v: MoneyView): string => {
  if (!v.latest) return v.all.length ? "残高の記録だけがある" : "";
  const items = new Map<string, Set<string>>();
  for (const r of v.records.money) items.set(r.cat, (items.get(r.cat) ?? new Set()).add(r.sub ?? ""));
  const shops = byShop(v.books);
  const names = [...new Set([...shops.slice(0, 90), ...[...shops].sort((a, b) => b.count - a.count).slice(0, 90)].map((s) => clip(noNumbers(s.name), 24)))];
  return [
    `明細があるのは ${v.first} 〜 ${v.latest}`,
    `項目：${[...items].map(([c, subs]) => `${c}${[...subs].some(Boolean) ? `（${[...subs].filter(Boolean).join("・")}）` : ""}`).join("、")}`,
    `よく出る相手の名前：${names.join("、")}`,
    `口座・カード：${[...new Set(v.records.money.map((r) => bankName(r.bank)).filter(Boolean))].join("、")}`,
  ].join("\n");
};

/* ------------------------------------------------------------ 質問に合わせて選ぶ明細 */

export interface MoneyAsk {
  /** 大項目・中項目 */
  items: string[];
  /** 店や口座の名前 */
  names: string[];
  dir: "out" | "in" | "both";
  balance: boolean;
  fixed: boolean;
}
export interface DiaryEvent extends Span {
  title: string;
}
export interface MoneyPick {
  text: string;
  /** 明細の番号（m1 など）→ 明細。AIが選んで合計するときに使う */
  rows: Map<string, MoneyRow>;
  /** 画面に出す「見たもの」 */
  seen: string;
  /** お金が大きく動いた日と月。日記もここを読ませる */
  days: string[];
  months: string[];
}

const ROWS_MAX = 130;
const BEFORE = 60;
const AFTER = 14;
/** 旅行などの前に払っていそうな、まとまった額 */
const EARLY_FROM = 3000;

export const pickMoney = (v: MoneyView, q: MoneyAsk, periods: Span[], events: DiaryEvent[]): MoneyPick => {
  const refs = new Map<string, MoneyRow>();
  const byId = new Map<string, string>();
  const out: string[] = [];
  const seen: string[] = [];
  const days: string[] = [];
  const months: string[] = [];
  let room = ROWS_MAX;
  /** 明細の行。枠を超えたら大きい順に残して、いくつ省いたかを書く */
  const list = (title: string, rows: MoneyRow[], max: number, signed = false): void => {
    if (rows.length === 0) return;
    const n = Math.max(0, Math.min(max, room, rows.length));
    const kept = new Set((n < rows.length ? [...rows].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, n) : rows).map((r) => r.id));
    out.push(`${title}${n < rows.length ? `（${rows.length}件のうち、金額の大きい${n}件だけ。上の合計は全部の分）` : `（${rows.length}件）`}`);
    for (const r of sortMoney(rows.filter((x) => kept.has(x.id))).reverse()) {
      let ref = byId.get(r.id);
      if (!ref) {
        ref = `m${refs.size + 1}`;
        byId.set(r.id, ref);
        refs.set(ref, r);
        room--;
      }
      out.push(`  ${ref} ${r.date} ${label(r)} ${r.amount > 0 && !signed ? "収入 " : signed ? (r.amount > 0 ? "入 " : "出 ") : ""}${yen(Math.abs(r.amount))}円 ${r.cat}${r.sub ? `/${r.sub}` : ""}${r.amount < 0 && !signed && v.part(r) !== "usual" ? `・${v.part(r) === "fixed" ? "決まって出る" : "特別"}` : ""}`);
    }
  };
  const inside = (s: Span): MoneyRow[] => v.books.filter((r) => inSpan(r.date, s));
  const wanted = (r: MoneyRow): boolean => (q.dir === "out" ? r.amount < 0 : q.dir === "in" ? r.amount > 0 : true);

  /* ---- 日記の出来事（旅行など）の前後 */
  for (const e of events.slice(0, 3)) {
    const near = eventCandidates(v.books, e.from, e.to, false).filter((r) => r.amount < 0);
    const chosen = new Set(eventDefaults(v.books, e.from, e.to, v.part));
    const main = near.filter((r) => chosen.has(r.id));
    const late = near.filter((r) => !chosen.has(r.id) && r.date > e.to && v.part(r) !== "fixed");
    const early = v.books.filter((r) => r.amount < 0 && r.date < e.from && r.date >= shiftDay(e.from, -BEFORE) && v.part(r) !== "fixed" && -r.amount >= EARLY_FROM);
    out.push(`◆ 出来事「${clip(e.title, 30)}」${spanText(e)} の前後の出費`);
    if (e.from > v.latest || e.to < v.first || Number(e.from.slice(0, 4)) < v.records.moneyStart) {
      out.push(`- この時期の家計簿の明細は無い（家計簿があるのは${v.records.moneyStart}年〜${v.latest}）`);
      continue;
    }
    out.push(`- この日にちに記録された出費（${PART_LABEL.fixed}は外した）の合計：${yen(flowOf(main).out)}円（${main.length}件）。関係ないものが混ざっていることも、カードが遅れて記録されて抜けていることもある`);
    list("- この日にちの明細", main, 60);
    list(`- あとの${AFTER}日の明細（カードはここに遅れて出ることがある）`, late, 50);
    list(`- 前の${BEFORE}日の、${yen(EARLY_FROM)}円以上の明細（予約や切符など、先に払った分があるかも）`, early, 30);
    seen.push(`「${clip(e.title, 16)}」の前後の明細${main.length + late.length + early.length}件`);
  }

  /* ---- 期間ごと */
  const years = [...new Set(v.books.map(yearOf))].sort((a, b) => a - b);
  // 項目は大項目・中項目の名前だけと、相手や口座の名前はどこに出てきても、くらべる（「住宅」で、名前に住宅と付く店まで混ざらないように）
  const cats = new Set(v.records.money.flatMap((r) => [flat(r.cat), flat(r.sub ?? "")]));
  type Filter = { word: string; test: (r: MoneyRow) => boolean };
  const itemFilter = (word: string): Filter => {
    const key = flat(word);
    const exact = cats.has(key);
    return { word, test: (r) => [r.cat, r.sub ?? ""].map(flat).some((c) => (exact ? c === key : c.includes(key))) };
  };
  const nameFilter = (word: string): Filter[] => {
    const key = flat(word).replace(/\d+/g, "");
    return key.length < 2 ? [] : [{ word, test: (r) => flat(noNumbers(`${r.name}/${r.bank}/${r.cat}/${r.sub ?? ""}`)).replace(/\d+/g, "").includes(key) }];
  };
  const filter: Filter[] = [...q.items.filter((w) => flat(w)).map(itemFilter), ...q.names.flatMap(nameFilter)];
  const whole: Span[] = years.length ? [{ from: `${years[0]}-01-01`, to: `${years.at(-1)}-12-31` }] : [];
  const thisYear: Span[] = years.length ? [{ from: `${years.at(-1)}-01-01`, to: `${years.at(-1)}-12-31` }] : [];
  const only = (q.balance || q.fixed) && filter.length === 0; // 残高や固定費だけの質問には、出入りの表は要らない
  const asked = periods.length ? periods.slice(0, 4) : events.length || only ? [] : filter.length ? whole : thisYear;
  const hits = new Map<string, boolean>();
  const match = (r: MoneyRow): boolean => {
    const known = hits.get(r.id);
    if (known !== undefined) return known;
    const ok = filter.some((f) => f.test(r));
    hits.set(r.id, ok);
    return ok;
  };

  for (const s0 of asked) {
    const s = cut(v, s0);
    const rows = inside(s);
    const head = spanText(s);
    if (rows.length === 0) {
      const old = v.records.money.filter((r) => inSpan(r.date, s));
      out.push(`◆ ${head}`);
      if (old.length === 0) out.push(`- この期間の明細は無い（明細があるのは ${v.first || "無し"} 〜 ${v.latest || "無し"}）`);
      else {
        out.push("- 家計簿をつける前なので、口座の一部の出入りだけ（出費や収入として合わせたり、ほかの年とくらべたりできない）");
        for (const a of accountsOf(old).slice(0, 6)) out.push(`  ${bankName(a.bank)}：出た ${yen(flowOf(a.rows).out)}円・入った ${yen(flowOf(a.rows).in)}円（${a.rows.length}件）`);
        list("- その明細", filter.length ? old.filter(match) : old, 40, true);
      }
      seen.push(`${head}（家計簿の記録なし）`);
      continue;
    }
    const before = spanDays(s) <= 366 && Number(s.from.slice(0, 4)) - 1 >= v.records.moneyStart ? inside(yearBefore(s)) : [];
    const beforeName = `去年の同じ時期（${spanText(yearBefore(s))}）`;

    if (filter.length > 0) {
      const got = rows.filter((r) => match(r) && wanted(r));
      out.push(`◆ ${head} の「${filter.map((f) => f.word).join("・")}」`);
      if (got.length === 0) {
        out.push("- 合う明細は見つからなかった（名前の書き方がちがうだけかもしれない）");
        seen.push(`${head}・「${filter.map((f) => f.word).slice(0, 3).join("・")}」は見つからず`);
        continue;
      }
      const f = flowOf(got);
      if (f.out) out.push(`- 出費の合計 ${yen(f.out)}円（${got.filter((r) => r.amount < 0).length}件）`);
      if (f.in) out.push(`- 収入の合計 ${yen(f.in)}円（${got.filter((r) => r.amount > 0).length}件）`);
      const was = before.filter((r) => match(r) && wanted(r));
      if (before.length) {
        const w = flowOf(was);
        if (f.out || w.out) out.push(`- ${beforeName}：出費 ${yen(w.out)}円（${was.length}件）、差 ${gap(f.out - w.out)}`);
        if (f.in || w.in) out.push(`- ${beforeName}：収入 ${yen(w.in)}円、差 ${gap(f.in - w.in)}`);
      }
      if (filter.length > 1) {
        for (const x of filter) {
          const one = got.filter(x.test);
          if (one.length) out.push(`- うち「${x.word}」：${yen(Math.abs(flowOf(one).out || flowOf(one).in))}円（${one.length}件。ほかと重なることがある）`);
        }
      }
      const byYear = new Map<number, MoneyRow[]>();
      for (const r of got) byYear.set(yearOf(r), [...(byYear.get(yearOf(r)) ?? []), r]);
      if (byYear.size > 1) out.push(`- 年ごと：${[...byYear].sort((a, b) => a[0] - b[0]).map(([y, l]) => `${y}年 ${yen(flowOf(l).out || flowOf(l).in)}円（${l.length}件）`).join("、")}`);
      if (spanDays(s) > 31) out.push(monthsLine(v, got, s));
      const shops = byShop(got);
      if (shops.length > 1) out.push(`- 相手ごと（多い順）：${shops.slice(0, 12).map((x) => `${clip(noNumbers(x.name), 24)} ${yen(x.value)}円（${x.count}件）`).join("、")}`);
      list("- 明細", got, 70);
      seen.push(`${head}・「${filter.map((x) => x.word).slice(0, 3).join("・")}」の明細${got.length}件`);
      if (f.out) days.push(...bigSpends(got.filter((r) => v.part(r) !== "fixed"), 4).map((r) => r.date));
      continue;
    }

    /* 項目や店の指定が無い：その期間の全体 */
    const parts = partsOf(rows, v.part);
    out.push(`◆ ${head} の全体`, `- ${partsText(parts)}`);
    if (before.length) {
      const b = partsOf(before, v.part);
      out.push(`- ${beforeName}：${partsText(b)}`, `- 去年との差：出費 ${gap(outOf(parts) - outOf(b))}（決まって出る ${gap(parts.fixed - b.fixed)}／ふだん ${gap(parts.usual - b.usual)}／特別 ${gap(parts.special - b.special)}）、収入 ${gap(parts.in - b.in)}`);
      if (uncategorized(before) >= 20) out.push(`- 去年は未分類が${uncategorized(before)}件あるので、項目ごとの差はそのぶんずれている`);
    }
    for (const [dir, name] of [["out", "出費の項目"], ["in", "収入の中身"]] as const) {
      if (q.dir !== "both" && q.dir !== dir) continue;
      const items = compareItems(rows, before, dir);
      if (items.length) out.push(`- ${name}${before.length ? "（金額／去年の同じ時期／差）" : ""}：${items.slice(0, 18).map((c) => `${c.name} ${yen(c.value)}円${before.length ? `／${yen(c.prev)}円／${gap(c.value - c.prev)}` : ""}`).join("、")}`);
      if (dir === "out" && before.length) {
        for (const c of byGap(items).filter((x) => x.value > x.prev).slice(0, 3)) {
          const [a, b] = [rows, before].map((l) => byShop(l.filter((r) => r.amount < 0 && itemOf(r) === c.name)).slice(0, 4).map((x) => `${clip(noNumbers(x.name), 20)} ${yen(x.value)}円`).join("、"));
          out.push(`- 増えた「${c.name}」の中身：この期間は ${a || "無し"}。去年は ${b || "無し"}`);
        }
      }
    }
    const loose = rows.filter((r) => r.amount < 0 && v.part(r) !== "fixed");
    const shops = byShop(loose);
    if (q.dir !== "in" && shops.length) {
      out.push(`- よく使った所（回数の多い順）：${[...shops].sort((a, b) => b.count - a.count).slice(0, 8).map((x) => `${clip(noNumbers(x.name), 20)} ${x.count}回 ${yen(x.value)}円`).join("、")}`);
      out.push(`- 金額の大きい所：${shops.slice(0, 8).map((x) => `${clip(noNumbers(x.name), 20)} ${yen(x.value)}円（${x.count}件）`).join("、")}`);
    }
    if (spanDays(s) > 31) out.push(monthsLine(v, loose, s, "決まって出るもの以外の出費"));
    const big = bigSpends(loose, 12);
    // 短い期間なら、明細を全部見せる
    if (rows.filter(wanted).length <= 60) list("- 明細", rows.filter(wanted), 60);
    else list("- 大きかった出費", big, 12);
    const inYear = findDoubles(rows);
    if (inYear.length) out.push(`- 通販とカードで二重に数えていそうな買い物が${inYear.length}組（${yen(inYear.reduce((n, [a]) => n - a.amount, 0))}円）、合計に入っている`);
    seen.push(`${head}の集計と明細`);
    if (q.dir !== "in") {
      days.push(...big.filter((r) => v.part(r) === "special").slice(0, 6).map((r) => r.date));
      const top = monthSums(loose).sort((a, b) => b[1] - a[1])[0];
      if (top) months.push(top[0]);
    }
  }

  /* ---- 決まって出るお金 */
  if (q.fixed) {
    out.push(`◆ ${PART_LABEL.fixed}（同じ相手にほぼ毎月出ているものを、アプリが見つけた）`);
    for (const f of v.fixed.slice(0, 30)) out.push(`- ${clip(noNumbers(f.name), 30)}：${f.average ? "平均 " : ""}${yen(f.amount)}円、毎月${f.day}日ごろ、${f.cat}${f.active ? "" : `、${f.last}で止まっている`}${f.change ? `、${f.change.month}から ${gap(f.change.diff)}` : ""}`);
    if (v.fixed.length === 0) out.push("- まだ見つからない");
    const yearly = findYearly(v.books, v.fixed);
    if (yearly.length) out.push(`- 年に1回くらいのもの：${yearly.slice(0, 10).map((y) => `${clip(noNumbers(y.name), 24)} ${yen(-y.row.amount)}円（前は${y.row.date}）`).join("、")}`);
    seen.push("毎月決まって出るお金の一覧");
  }

  /* ---- 残高 */
  if (q.balance) {
    out.push("◆ 残高の動き");
    const range = periods.length ? { from: periods.map((p) => p.from).sort()[0], to: periods.map((p) => p.to).sort().at(-1) as string } : null;
    const show = (name: string, spots: Spot[], brief = false): void => {
      if (spots.length === 0) return;
      out.push(balanceLine(name, spots));
      if (brief) return;
      const ends = monthEnds(spots).filter((x) => !range || (x.date >= shiftDay(range.from, -31) && x.date <= shiftDay(range.to, 31))).slice(0, range ? 36 : 14).reverse();
      if (ends.length) out.push(`  月の終わり：${ends.map((x) => `${x.date.slice(0, 7)} ${yen(x.value)}円${x.diff === null ? "" : `（${gap(x.diff)}）`}`).join("、")}`);
      const within = range ? spots.filter((x) => inSpan(x.date, range)) : spots;
      if (within.length > 1) {
        const [lo, hi] = [within.reduce((a, b) => (b.value < a.value ? b : a)), within.reduce((a, b) => (b.value > a.value ? b : a))];
        out.push(`  いちばん多かった日 ${hi.date} ${yen(hi.value)}円、少なかった日 ${lo.date} ${yen(lo.value)}円`);
      }
    };
    show("銀行の残高（明細から計算。株や投資信託は入っていない）", v.bank.total);
    for (const x of v.bank.items) show(bankName(x.name), x.spots, !q.names.some((n) => flat(x.name).includes(flat(n))));
    show("株なども入れた残高（マネーフォワードの資産推移。ローンは引いていない）", v.all);
    const last = v.records.balance.points.at(-1);
    if (last) out.push(`  いまの中身：${v.records.balance.items.map((n, i) => `${n} ${yen(last.values[i] ?? 0)}円`).join("、")}`);
    if (v.bank.total.length === 0 && v.all.length === 0) out.push("- 残高の記録はまだ無い（「資産」の「くわしく」で口座の残高を1回入れると出る）");
    seen.push("残高の動き");
  }
  return { text: out.filter(Boolean).join("\n"), rows: refs, seen: seen.join("、"), days: [...new Set(days)], months: [...new Set(months)] };
};

const monthSums = (rows: MoneyRow[]): Array<[string, number]> => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(monthKey(r), (m.get(monthKey(r)) ?? 0) + Math.abs(r.amount));
  return [...m];
};
/** 月ごとの合計と、途中の月を除いた平均 */
const monthsLine = (v: MoneyView, rows: MoneyRow[], s: Span, name = ""): string => {
  const sums = new Map(monthSums(rows));
  const list: string[] = [];
  const [from, to] = [[s.from, v.books.reduce((d, r) => (r.date < d ? r.date : d), v.latest)].sort().at(-1) as string, [s.to, v.latest].sort()[0]];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = Number(m.slice(5)) === 12 ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, "0")}`) list.push(m);
  const full = list.filter((m) => m !== unfinished(v));
  const avg = full.length >= 2 ? `。途中の月を除いた${full.length}か月の平均 ${yen(full.reduce((n, m) => n + (sums.get(m) ?? 0), 0) / full.length)}円` : "";
  return `- ${name ? `${name}、` : ""}月ごと：${list.slice(-24).map((m) => `${m} ${yen(sums.get(m) ?? 0)}円`).join("、")}${avg}`;
};

/* ------------------------------------------------------------ 日ごと・月ごとの表に使う */

export const dailySpend = (v: MoneyView): Map<string, Parts> => {
  const by = new Map<string, MoneyRow[]>();
  for (const r of v.books) by.set(r.date, [...(by.get(r.date) ?? []), r]);
  return new Map([...by].map(([d, l]) => [d, partsOf(l, v.part)]));
};
export const monthlySpend = (v: MoneyView): Map<string, Parts> => {
  const by = new Map<string, MoneyRow[]>();
  for (const r of v.books) {
    const l = by.get(monthKey(r));
    if (l) l.push(r);
    else by.set(monthKey(r), [r]);
  }
  return new Map([...by].map(([d, l]) => [d, partsOf(l, v.part)]));
};
/* ------------------------------------------------------------ 答えの仕上げ */

/** 答えの中の [[合計1]] を、AIが選んだ明細の番号からアプリで足した金額に入れかえる */
export const settleSums = (answer: string, sums: unknown, rows: Map<string, MoneyRow>): { answer: string; totals: number[]; notes: string[] } => {
  const totals: number[] = [];
  const notes: string[] = [];
  const list = (Array.isArray(sums) ? sums : []).map((x) => {
    const r = (x && typeof x === "object" ? x : {}) as { label?: unknown; ids?: unknown };
    const ids = [...new Set((Array.isArray(r.ids) ? r.ids : []).filter((id): id is string => typeof id === "string" && rows.has(id)))];
    const f = flowOf(ids.map((id) => rows.get(id) as MoneyRow));
    if (f.out) totals.push(f.out);
    if (f.in) totals.push(f.in);
    // 出費と収入は足し引きしない
    const text = f.out && f.in ? `出費${yen(f.out)}円・収入${yen(f.in)}円` : `${yen(f.out || f.in)}円`;
    return { label: typeof r.label === "string" ? r.label.trim() : "", count: ids.length, text };
  });
  const out = answer.replace(/[[［]{1,2}\s*合計\s*(\d+)\s*[\]］]{1,2}(?:\s*円)?/g, (_, n: string) => {
    const s = list[Number(n) - 1];
    if (!s || s.count === 0) return "（合計は出せなかった）";
    return s.text;
  });
  for (const s of list) if (s.count > 0) notes.push(`${s.label || "合計"}：明細${s.count}件で${s.text}`);
  return { answer: out, totals, notes };
};

const NUM = /(?:([\d,.]+)億)?(?:([\d,.]+)万)?(?:([\d,.]+)千)?([\d,]+)?円/g;
const plain = (s: string | undefined): number => Number((s ?? "").replace(/,/g, "") || 0);
const amounts = (s: string): Array<{ text: string; value: number; step: number }> =>
  [...s.normalize("NFKC").matchAll(NUM)].map((m) => {
    const value = Math.round(plain(m[1]) * 100_000_000 + plain(m[2]) * 10_000 + plain(m[3]) * 1000 + plain(m[4]));
    // 丸めた言い方（12万円・120,000円）は、丸めた幅の中に元の数字があればよい
    const digits = String(value);
    return { text: m[0], value, step: 10 ** (digits.length - digits.replace(/0+$/, "").length) };
  });
/** 答えに出てくる金額のうち、渡した記録のどこにも無いもの（AIが自分で計算したか、まちがえたかもしれない） */
export const strangeAmounts = (answer: string, sources: string, totals: number[] = []): string[] => {
  const known = [...amounts(sources).map((x) => x.value), ...totals];
  return [...new Set(amounts(answer).filter((x) => x.value >= 1000 && !known.some((k) => Math.abs(k - x.value) <= (x.step > 1 ? x.step * 0.5 : 0))).map((x) => x.text))];
};
