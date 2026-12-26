// 家計の見せ方6つの計算。金額・店・口座は全部作りもの
import { test } from "node:test";
import assert from "node:assert/strict";
import type { MoneyRow } from "../src/domain/money.ts";
import {
  bookRows, byGap, byShop, compareItems, dropFixed, eventCandidates, eventDefaults, findFixed, findYearly, isItem, monthlyParts, nameKey, NO_MARKS, normalizeEvents, normalizeMarks,
  normalizeYears, outOf, partReader, partsOf, samePeriod, setPart, summarize, usualPerMonth,
} from "../src/domain/moneyInsight.ts";

let n = 0;
const row = (date: string, name: string, amount: number, over: Partial<MoneyRow> = {}): MoneyRow => ({ id: `r${++n}`, date, name, amount, bank: "カードA", cat: "食費", ...over });
const mm = (m: number): string => String(m).padStart(2, "0");
/** 毎月 day 日に出る明細 */
const monthly = (name: string, day: number, amount: (m: number) => number, from = 1, to = 12, year = 2026): MoneyRow[] =>
  Array.from({ length: to - from + 1 }, (_, i) => row(`${year}-${mm(from + i)}-${mm(day)}`, name, -amount(from + i), { cat: "住宅" }));

test("決まって出るお金：毎月1回・同じころのものを拾い、名前の月の数字は見ない", () => {
  const rows = [
    ...monthly("家賃X", 27, () => 60000),
    ...Array.from({ length: 12 }, (_, i) => row(`2026-${mm(i + 1)}-10`, `電気 26/${mm(i + 1)}`, -(8000 + i * 300))),
    // よく行く店・ばらばらの日・2か月だけのものは入れない
    ...Array.from({ length: 24 }, (_, i) => row(`2026-${mm((i % 12) + 1)}-${mm(i < 12 ? 3 : 18)}`, "スーパーY", -3000)),
    row("2026-01-02", "本屋Z", -1500), row("2026-02-17", "本屋Z", -1500), row("2026-03-28", "本屋Z", -1500), row("2026-04-09", "本屋Z", -1500),
    row("2026-11-05", "新しいのW", -900), row("2026-12-05", "新しいのW", -900),
  ];
  const fixed = findFixed(rows);
  assert.deepEqual(fixed.map((f) => [f.key, f.day, f.average, f.active]), [["家賃x", 27, false, true], ["電気/", 10, true, true]]);
  assert.equal(fixed[0].amount, 60000);
  assert.equal(fixed[1].amount, Math.round((9800 + 10100 + 10400 + 10700 + 11000 + 11300) / 6));
  assert.equal(nameKey("電気 26/01"), nameKey("電気　26/12"));
});

test("決まって出るお金：値上がり・止まったもの・年をまたいで続くもの", () => {
  const rows = [
    ...monthly("動画F", 5, (m) => (m < 7 ? 1000 : 1200)),
    ...monthly("読み放題G", 26, () => 980, 1, 9),
    ...monthly("音楽H", 8, () => 500, 11, 12, 2025), ...monthly("音楽H", 8, () => 500, 1, 12),
    ...monthly("古いのJ", 8, () => 500, 1, 6, 2025),
  ];
  const by = new Map(findFixed(rows).map((f) => [f.name, f]));
  assert.deepEqual(by.get("動画F")?.change, { month: "2026-07", diff: 200 });
  assert.equal(by.get("読み放題G")?.active, false);
  assert.equal(by.get("音楽H")?.rows.length, 14);
  assert.equal(by.get("音楽H")?.change, undefined);
  assert.equal(by.has("古いのJ"), false, "1年以上前に止まったものは出さない");
});

test("年に1回くらいのもの：1年あけて近い金額のもの", () => {
  const rows = [row("2025-05-20", "車の保険", -30000), row("2026-05-18", "車の保険", -32000), row("2025-03-01", "店K", -5000), row("2026-10-01", "店K", -5000), row("2025-06-01", "店L", -1000), row("2026-06-01", "店L", -9000)];
  assert.deepEqual(findYearly(rows, findFixed(rows)).map((y) => [y.name, y.row.date]), [["車の保険", "2026-05-18"]]);
});

test("分け方：決まって出る・特別・ふだん。引き出しは特別にしない。本人の印が勝つ", () => {
  const rent = monthly("家賃X", 27, () => 60000);
  const trip = row("2026-08-14", "宿B", -62000, { cat: "趣味・娯楽" });
  const gift = row("2026-08-15", "お祝い", -5000, { cat: "特別な支出" });
  const cash = row("2026-08-16", "ATM", -50000, { cat: "現金・カード" });
  const food = row("2026-08-17", "スーパー", -3000);
  const pay = row("2026-08-25", "給料", 300000, { cat: "収入", sub: "給与" });
  const rows = [...rent, trip, gift, cash, food, pay];
  const read = (marks = NO_MARKS): ReturnType<typeof partReader> => partReader(findFixed(rows, marks), marks);
  assert.deepEqual([rent[0], trip, gift, cash, food].map(read()), ["fixed", "special", "special", "usual", "usual"]);
  assert.deepEqual(partsOf(rows, read()), { fixed: 720000, usual: 53000, special: 67000, in: 300000 });
  assert.equal(outOf(partsOf(rows, read())), 840000);
  // 1件だけ直す
  const usual = setPart(NO_MARKS, trip, "usual");
  assert.equal(read(usual)(trip), "usual");
  // 決まって出るに入れる・外す
  const fixedFood = setPart(setPart(NO_MARKS, food, "special"), food, "fixed");
  assert.equal(read(fixedFood)(food), "fixed");
  const loose = dropFixed(NO_MARKS, nameKey("家賃X"));
  assert.equal(read(loose)(rent[0]), "special");
  assert.equal(read(setPart(loose, rent[0], "fixed"))(rent[3]), "fixed");
  // 決まって出るもののうち1か月だけ特別にしても、ほかの月はそのまま
  const one = setPart(NO_MARKS, rent[4], "special");
  assert.deepEqual([rent[4], rent[5]].map(read(one)), ["special", "fixed"]);
  const months = monthlyParts(rows, read());
  assert.deepEqual([months[0].fixed, months[7].special, months[7].in], [60000, 67000, 300000]);
});

test("ふだんのお金の月平均：途中の月は数えない", () => {
  const p = (usual: number): { fixed: number; usual: number; special: number; in: number } => ({ fixed: 0, usual, special: 0, in: 0 });
  assert.equal(usualPerMonth([p(100), p(200), p(10)], 3), 150);
  assert.equal(usualPerMonth([p(100), p(200), p(300), p(0)], null), 200);
  assert.equal(usualPerMonth([p(100)], null), null);
});

test("去年とくらべる：年の途中なら同じ月日まで。収入は中項目で見る", () => {
  const prev = [row("2025-03-01", "a", -100), row("2025-12-30", "a", -900), row("2025-03-02", "b", -50, { cat: "日用品" }), row("2025-03-25", "給料", 1000, { cat: "収入", sub: "給与" })];
  const now = [row("2026-03-01", "a", -300), row("2026-03-25", "給料", 1200, { cat: "収入", sub: "給与" }), row("2026-04-01", "還元", 5, { cat: "収入" })];
  const same = samePeriod(prev, "2026-06-30");
  assert.equal(same.length, 3);
  assert.equal(samePeriod(prev, null).length, 4);
  assert.deepEqual(compareItems(now, same, "out"), [{ name: "食費", value: 300, prev: 100 }, { name: "日用品", value: 0, prev: 50 }]);
  assert.deepEqual(compareItems(now, same, "in"), [{ name: "給与", value: 1200, prev: 1000 }, { name: "収入", value: 5, prev: 0 }]);
  assert.deepEqual(byGap([{ name: "x", value: 100, prev: 90 }, { name: "y", value: 1, prev: 50 }]).map((c) => c.name), ["y", "x"]);
  assert.equal(isItem(now[1], "給与", "in"), true);
  assert.equal(isItem(now[1], "給与", "out"), false);
});

test("店ごと：店の番号はまとめ、通販は品名でなくサイトでまとめる", () => {
  const shops = byShop([row("2026-01-01", "店M 12号店", -100), row("2026-01-02", "店M 3号店", -200), row("2026-01-03", "本の題名1", -500, { bank: "Amazon.co.jp" }), row("2026-01-04", "ペン", -50, { bank: "Amazon.co.jp" })]);
  assert.deepEqual(shops.map((s) => [s.value, s.count]), [[550, 2], [300, 2]]);
  assert.equal(shops[0].name, "Amazon.co.jp");
});

test("できごと：遅れて記録された分まで候補に出し、決まって出るお金ははじめから外す", () => {
  const rent = monthly("家賃X", 14, () => 60000);
  const rows = [...rent, row("2026-08-14", "宿B", -62000), row("2026-08-25", "食堂", -5800), row("2026-07-01", "切符", -20000), row("2026-09-10", "別の", -1)];
  const part = partReader(findFixed(rows), NO_MARKS);
  assert.deepEqual(eventCandidates(rows, "2026-08-13", "2026-08-15", false).map((r) => r.name), ["家賃X", "宿B", "食堂"]);
  assert.ok(eventCandidates(rows, "2026-08-13", "2026-08-15", true).some((r) => r.name === "切符"));
  assert.deepEqual(eventDefaults(rows, "2026-08-13", "2026-08-15", part), [rows.find((r) => r.name === "宿B")?.id]);
});

test("1年のまとめ：大きかったもの・よく使った所・去年からの増減（決まって出るものは外す）", () => {
  const now = [...monthly("家賃X", 27, () => 60000), row("2026-08-14", "宿B", -62000, { cat: "趣味・娯楽" }), row("2026-08-01", "スーパー", -10), row("2026-08-02", "スーパー", -10)];
  const prev = [row("2025-08-01", "本", -3000, { cat: "教養・教育" })];
  const s = summarize(now, prev, partReader(findFixed(now), NO_MARKS));
  assert.deepEqual(s.big.map((r) => r.name), ["宿B", "スーパー", "スーパー"]);
  assert.deepEqual([s.shops[0].name, s.shops[0].count], ["スーパー", 2]);
  assert.deepEqual(s.up.map((c) => c.name), ["住宅", "趣味・娯楽", "食費"]);
  assert.deepEqual(s.down.map((c) => c.name), ["教養・教育"]);
  assert.equal(summarize(now, null, () => "usual").prev, null);
});

test("保存した印・できごと・年は、おかしな中身を捨てて読む", () => {
  assert.deepEqual(normalizeMarks({ rows: { a: "special", b: "変" }, names: { x: "fixed", y: 3 } }), { rows: { a: "special" }, names: { x: "fixed" } });
  assert.deepEqual(normalizeMarks(null), NO_MARKS);
  assert.deepEqual(normalizeEvents([{ id: "e", from: "2026-01-01", to: "2026-01-02", ids: ["a", 1] }, { id: "z", from: "変" }, 3]), [{ id: "e", title: "できごと", from: "2026-01-01", to: "2026-01-02", ids: ["a"] }]);
  assert.deepEqual(normalizeYears([2025, "x", 2026, 2025, 1]), [2026, 2025]);
  assert.deepEqual(bookRows([row("2024-01-01", "a", -1), row("2025-01-01", "a", -1), row("2025-01-01", "a", -1, { skip: true })], 2025).length, 1);
});
