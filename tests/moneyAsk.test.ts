// お金の記録をAIに渡す形（数字は全部作りもの）
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyRecords, hideSecrets, noNumbers } from "../src/domain/askRecords.ts";
import type { MoneyRow } from "../src/domain/money.ts";
import { yen } from "../src/domain/money.ts";
import { compareItems, outOf, partsOf } from "../src/domain/moneyInsight.ts";
import { moneyCatalog, moneyOverview, openMoney, pickMoney, settleSums, strangeAmounts, type MoneyAsk } from "../src/domain/moneyAsk.ts";
import { readYear } from "../src/components/money/yearData.ts";

let n = 0;
const row = (date: string, name: string, amount: number, x: Partial<MoneyRow> = {}): MoneyRow => ({ id: `r${++n}`, date, name, amount, bank: "カードA", cat: "食費", ...x });
const monthly = (y: number, last: number, day: string, name: string, amount: number, x: Partial<MoneyRow>): MoneyRow[] => Array.from({ length: last }, (_, i) => row(`${y}-${String(i + 1).padStart(2, "0")}-${day}`, name, amount, x));
const RENT = { cat: "住宅", bank: "銀行B 1234567" };
const rows: MoneyRow[] = [
  ...monthly(2025, 12, "27", "家賃X", -60000, RENT), ...monthly(2026, 11, "27", "家賃X", -60000, RENT),
  ...monthly(2025, 12, "25", "給料", 300000, { cat: "収入", sub: "給与", bank: "銀行B 1234567" }), ...monthly(2026, 11, "25", "給料", 310000, { cat: "収入", sub: "給与", bank: "銀行B 1234567" }),
  ...monthly(2025, 12, "10", "スーパーM 12号店", -20000, { sub: "食料品" }), ...monthly(2026, 12, "10", "スーパーM 3号店", -25000, { sub: "食料品" }),
  row("2026-08-14", "海辺の宿", -62000, { cat: "趣味・娯楽", sub: "旅行" }), row("2026-08-20", "高速道路", -4800, { cat: "交通費" }), row("2026-07-05", "切符の予約", -21000, { cat: "交通費" }),
  row("2026-08-15", "口座の移動", -50000, { cat: "未分類", skip: true }), row("2025-08-02", "本屋", -3000, { cat: "教養・教育" }), row("2024-05-01", "昔の買い物", -1500, { bank: "通販C" }),
  row("2026-12-24", "ケーキ屋", -4000),
];
const TODAY = "2026-12-26";
const view = openMoney({ ...emptyRecords(TODAY), money: rows, banks: { "銀行B 1234567": [{ date: "2026-12-24", balance: 1_000_000 }] }, moneyEvents: [{ id: "e", title: "夏の旅行", from: "2026-08-13", to: "2026-08-15", ids: [rows.find((r) => r.name === "海辺の宿")!.id] }] });
const ask = (x: Partial<MoneyAsk> = {}): MoneyAsk => ({ items: [], names: [], dir: "both", balance: false, fixed: false, ...x });
const YEAR = [{ from: "2026-01-01", to: "2026-12-31" }];

test("年の合計と去年との差は、資産の画面と同じ数字になる", () => {
  const screen = readYear({ rows, books: view.books, year: 2026, start: 2025, part: view.part, bank: null, today: TODAY });
  const [now, prev] = [partsOf(screen.rows, view.part), partsOf(screen.prev!, view.part)];
  const { text } = pickMoney(view, ask(), YEAR, []);
  assert.ok(text.includes(`出費 ${yen(outOf(now))}円`), text);
  assert.ok(text.includes(`出費 ${yen(outOf(prev))}円`));
  assert.ok(moneyOverview(view).join("\n").includes(`2026年（12/24まで）：出費 ${yen(outOf(now))}円`));
  const food = compareItems(screen.rows, screen.prev!, "out").find((c) => c.name === "食費")!;
  assert.ok(text.includes(`食費 ${yen(food.value)}円／${yen(food.prev)}円／＋${yen(food.value - food.prev)}円`), text);
  // 計算対象外は入らない。差し引きの言葉も無い
  assert.doesNotMatch(text, /口座の移動|差し引き|黒字|赤字/);
});

test("店の名前で絞る：番号ちがいの店も合わせ、月ごと・平均（途中の月は抜く）・去年の同じ時期も出す", () => {
  const p = pickMoney(view, ask({ names: ["すーぱーM"] }), YEAR, []);
  assert.match(p.text, /出費の合計 300,000円（12件）/);
  assert.match(p.text, /去年の同じ時期（2025\/01\/01〜12\/24）：出費 240,000円（12件）、差 ＋60,000円/);
  assert.match(p.text, /途中の月を除いた11か月の平均 25,000円/);
  assert.equal(p.rows.size, 12);
  assert.match(p.seen, /明細12件/);
  // 期間を言わなければ、家計簿の全部の年を年ごとに
  assert.match(pickMoney(view, ask({ names: ["スーパーM"] }), [], []).text, /年ごと：2025年 240,000円（12件）、2026年 300,000円（12件）/);
  assert.match(pickMoney(view, ask({ names: ["無い店"] }), YEAR, []).text, /見つからなかった（名前の書き方がちがうだけかもしれない）/);
});

test("項目で絞る：同じ名前の項目だけ。名前にその言葉が入った店は混ぜない", () => {
  const more = openMoney({ ...emptyRecords(TODAY), money: [...rows, row("2026-05-05", "住宅の本屋", -9000, { cat: "教養・教育" })] });
  assert.match(pickMoney(more, ask({ items: ["住宅"] }), YEAR, []).text, /出費の合計 660,000円（11件）/);
  assert.match(pickMoney(more, ask({ items: ["旅行"] }), YEAR, []).text, /出費の合計 62,000円（1件）/);
});

test("旅行の前後：日にちの中・遅れて出た分・先に払った分を分けて出し、決まって出るものは外す", () => {
  const p = pickMoney(view, ask({ dir: "out" }), [], [{ title: "海の旅行", from: "2026-08-13", to: "2026-08-15" }]);
  assert.match(p.text, /合計：62,000円（1件）/);
  assert.match(p.text, /あとの14日の明細[^\n]*\n[^\n]*高速道路 4,800円/);
  assert.match(p.text, /先に払った分があるかも）（\d件）[\s\S]*切符の予約 21,000円/);
  assert.doesNotMatch(p.text, /家賃X/);
  // 家計簿より前の出来事は、無いと言う
  assert.match(pickMoney(view, ask(), [], [{ title: "昔の旅行", from: "2020-08-13", to: "2020-08-15" }]).text, /この時期の家計簿の明細は無い/);
});

test("家計簿をつける前の年は口座の出入りだけ、明細の無い時期は無いと言う", () => {
  assert.match(pickMoney(view, ask(), [{ from: "2024-01-01", to: "2024-12-31" }], []).text, /口座の一部の出入りだけ[\s\S]*通販C：出た 1,500円/);
  assert.match(pickMoney(view, ask(), [{ from: "2019-01-01", to: "2019-12-31" }], []).text, /この期間の明細は無い/);
});

test("残高・決まって出るお金。口座の番号は消える", () => {
  const p = pickMoney(view, ask({ balance: true, fixed: true }), [], []);
  assert.match(p.text, /家賃X：60,000円、毎月27日ごろ/);
  assert.match(p.text, /銀行の残高[^\n]*1,000,000円（2026-12-24）/);
  for (const t of [p.text, moneyCatalog(view), moneyOverview(view).join("\n")]) assert.doesNotMatch(t, /1234567/);
  assert.match(moneyCatalog(view), /スーパーM/);
  assert.equal(noNumbers("カード １２３４-5678 9012"), "カード …");
  assert.equal(noNumbers("会費2026"), "会費2026");
});

test("AIが選んだ明細の合計は、アプリが足して入れる。知らない番号は数えない。出費と収入は差し引きしない", () => {
  const p = pickMoney(view, ask({ dir: "out" }), [], [{ title: "旅行", from: "2026-08-13", to: "2026-08-15" }]);
  const id = (name: string): string => [...p.rows].find(([, r]) => r.name === name)![0];
  const s = settleSums("旅行は[[合計1]]くらい。[[合計2]]", [{ label: "夏の旅行", ids: [id("海辺の宿"), id("高速道路"), id("切符の予約"), id("海辺の宿"), "m999"] }], p.rows);
  assert.equal(s.answer, "旅行は87,800円くらい。（合計は出せなかった）");
  assert.deepEqual(s.notes, ["夏の旅行：明細3件で87,800円"]);
  const m = new Map<string, MoneyRow>([["m1", row("2026-01-01", "a", -100)], ["m2", row("2026-01-01", "b", 300)]]);
  assert.equal(settleSums("[[合計1]]円", [{ ids: ["m1", "m2"] }], m).answer, "出費100円・収入300円");
});

test("記録に無い金額を見つける。丸めた言い方と、アプリが足した分は通す", () => {
  const src = "食費 123,456円、宿 62,000円";
  assert.deepEqual(strangeAmounts("食費は約12万円、宿は6万2千円、合わせて185,456円", src), ["185,456円"]);
  assert.deepEqual(strangeAmounts("合わせて185,456円", src, [185456]), []);
  assert.deepEqual(strangeAmounts("500円くらい", src), []);
});

test("日記に書いてあっても、番号・鍵・細かい座標は伏せる。日付や金額はそのまま", () => {
  const s = hideSecrets("2026-12-26 パスワードは abc12345 にした。カード 1234-5678-9012-3456。35.123456,139.654321 で 1,234,567円。口座番号：7654321");
  assert.doesNotMatch(s, /abc12345|5678|123456,|7654321/);
  assert.match(s, /^2026-12-26 /);
  assert.match(s, /1,234,567円/);
  assert.equal(hideSecrets("2026-12-24 2026-12-25 2026-12-26"), "2026-12-24 2026-12-25 2026-12-26");
});
