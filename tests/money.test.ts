// 家計（マネフォの CSV）。金額・店・口座は全部作りもの
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountsOf, axisTicks, bigSpends, byCategory, counted, decodeCsv, findDoubles, flowOf, moneyByMonth, monthlyFlow, MoneyImportError, parseMoneyCsv, planImport, shortYen,
  type MoneyFile, type MoneyRow,
} from "../src/domain/money.ts";

const HEAD = "計算対象,日付,内容,金額（円）,保有金融機関,大項目,中項目,メモ,振替,ID";
const row = (id: string, date: string, amount: number, over: Partial<MoneyRow> = {}): MoneyRow => ({ id, date, name: "店A", amount, bank: "カードA", cat: "食費", ...over });
const file = (rows: MoneyRow[], modified = 1): MoneyFile => ({ name: "x.csv", modified, rows });
const spread = (year: number, prefix = ""): MoneyRow[] => [row(`${prefix}${year}a`, `${year}-01-05`, -100), row(`${prefix}${year}b`, `${year}-06-05`, -200)];

test("CSVを読む：BOM・囲み・カンマや改行入りの内容・振替と計算対象外", () => {
  const csv = `\uFEFF${HEAD}\n1,2026/01/02,"店A, ""本店""\n2階",-1200,カードA,食費,外食,,0,a1\n0,2026/01/03,振替,"-5,000",銀行A,,,メモ,1,a2\r\n1,2026/1/4,給料,300000,銀行A,収入,給与,,0,a3\n`;
  const rows = parseMoneyCsv(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { id: "a1", date: "2026-01-02", name: '店A, "本店"\n2階', amount: -1200, bank: "カードA", cat: "食費", sub: "外食" });
  assert.deepEqual(rows[1], { id: "a2", date: "2026-01-03", name: "振替", amount: -5000, bank: "銀行A", cat: "未分類", memo: "メモ", skip: true });
  assert.equal(rows[2].date, "2026-01-04");
  assert.deepEqual(flowOf(counted(rows)), { out: 1200, in: 300000 });
});

test("CSVを読む：違うファイル・読めない行は、欠けたまま入れずにエラー。IDが空なら中身から作る", () => {
  assert.throws(() => parseMoneyCsv("a,b\n1,2"), MoneyImportError);
  assert.throws(() => parseMoneyCsv(""), MoneyImportError);
  assert.throws(() => parseMoneyCsv(`${HEAD}\n1,2026/02/31,店,-1,銀行,食費,,,0,x`), /2行目/);
  assert.throws(() => parseMoneyCsv(`${HEAD}\n1,2026/02/01,店,abc,銀行,食費,,,0,x`), /2行目/);
  const same = parseMoneyCsv(`${HEAD}\n1,2026/02/01,店,-1,銀行,食費,,,0,\n1,2026/02/01,店,-1,銀行,食費,,,0,`);
  assert.equal(new Set(same.map((r) => r.id)).size, 2);
});

test("文字の種類：UTF-8 と Shift_JIS", () => {
  assert.equal(decodeCsv(new TextEncoder().encode("日付")), "日付");
  assert.equal(decodeCsv(new Uint8Array([0x93, 0xfa, 0x95, 0x74])), "日付");
});

test("取り込み：出し直した年は丸ごと入れかわり、ほかの年は残る。件数も出る", () => {
  const now = [...spread(2025), ...spread(2026)];
  const next = [row("2026a", "2026-01-05", -100, { cat: "日用品" }), row("2026c", "2026-07-01", -300)];
  const plan = planImport(now, [file(next)]);
  assert.deepEqual(plan.years, [{ year: 2026, total: 2, again: true, added: 1, changed: 1, removed: 1 }]);
  assert.deepEqual(plan.rows.map((r) => r.id).sort(), ["2025a", "2025b", "2026a", "2026c"]);
  // 同じファイルをもう一度入れても変わらない
  assert.deepEqual(planImport(plan.rows, [file(next)]).years, [{ year: 2026, total: 2, again: true, added: 0, changed: 0, removed: 0 }]);
});

test("取り込み：何年分でもまとめて。同じ年が2つあれば新しいファイルを使う", () => {
  const plan = planImport([], [file(spread(2026, "new"), 20), file(spread(2026, "old"), 10), file(spread(2012), 1)]);
  assert.deepEqual(plan.years.map((y) => [y.year, y.total, y.again]), [[2026, 2, false], [2012, 2, false]]);
  assert.ok(plan.rows.every((r) => !r.id.startsWith("old")));
});

test("取り込み：1か月分だけのファイルは、その範囲だけ入れかえて年のほかの月を消さない", () => {
  const now = [...spread(2026), row("m1", "2026-06-20", -50)];
  const plan = planImport(now, [file([row("n1", "2026-06-01", -1), row("n2", "2026-06-30", -2)])]);
  assert.deepEqual(plan.rows.map((r) => r.id).sort(), ["2026a", "n1", "n2"]);
});

test("取り込み：日付が直されて別の日に動いた明細も、二重にならない", () => {
  const plan = planImport([row("x", "2026-05-31", -10)], [file([row("x", "2026-06-02", -10)])]);
  assert.deepEqual(plan.rows.map((r) => r.date), ["2026-06-02"]);
});

test("集計：月ごと・何に使った・大きかった出費（毎月同じ額のものは外す）", () => {
  const loan = [1, 2, 3, 4].map((m) => row(`l${m}`, `2026-0${m}-27`, -70000, { name: "ローン", cat: "住宅" }));
  const rows = [...loan, row("a", "2026-01-10", -90000, { name: "家電" }), row("b", "2026-01-11", -500), row("c", "2026-12-10", 200000, { cat: "収入" })];
  const m = monthlyFlow(rows);
  assert.deepEqual([m[0], m[11], m[5]], [{ out: 160500, in: 0 }, { out: 0, in: 200000 }, { out: 0, in: 0 }]);
  assert.deepEqual(byCategory(rows), [{ name: "住宅", value: 280000 }, { name: "食費", value: 90500 }]);
  assert.deepEqual(bigSpends(rows).map((r) => r.id), ["a", "b"]);
  assert.deepEqual([...moneyByMonth(rows).keys()].sort(), ["2026-01", "2026-02", "2026-03", "2026-04", "2026-12"]);
});

test("口座ごと：振替もふくめて、件数の多い順", () => {
  const list = accountsOf([row("a", "2012-01-01", -1, { bank: "銀行B" }), row("b", "2012-01-02", 5, { bank: "銀行A", skip: true }), row("c", "2012-01-03", -2, { bank: "銀行A" })]);
  assert.deepEqual(list.map((a) => [a.bank, a.rows.length]), [["銀行A", 2], ["銀行B", 1]]);
});

test("二重かも：通販とほかの明細で同じ金額・7日以内だけ。1つの明細は1回しか組にしない", () => {
  const shop = (id: string, date: string, amount: number): MoneyRow => row(id, date, amount, { bank: "楽天市場" });
  const rows = [shop("s1", "2026-05-01", -1000), shop("s2", "2026-05-02", -1000), shop("s3", "2026-05-01", -700), row("c1", "2026-05-03", -1000), row("c2", "2026-05-20", -700), row("c3", "2026-05-01", -1000, { skip: true }), row("c4", "2026-05-01", -1000, { bank: "カードB", date: "2026-06-01" })];
  assert.deepEqual(findDoubles(rows).map(([a, b]) => [a.id, b.id]), [["s1", "c1"]]);
});

test("グラフの目もり：きりのいい金額で、いちばん大きい棒が入る", () => {
  assert.deepEqual(axisTicks(1_225_000), [0, 500_000, 1_000_000, 1_500_000]);
  assert.deepEqual(axisTicks(400_000), [0, 100_000, 200_000, 300_000, 400_000]);
  assert.deepEqual(axisTicks(1_500_000).map(shortYen), ["0", "50万", "100万", "150万"]);
  for (const m of [0, 999, 1001, 12_345, 87_000, 210_000, 5_000_001, 99_999_999]) {
    const a = axisTicks(m);
    assert.ok(a[a.length - 1] >= m && a.length >= 3 && a.length <= 5, String(m));
    assert.ok(a.map(shortYen).every((l) => l.length <= 5), a.map(shortYen).join());
  }
});
