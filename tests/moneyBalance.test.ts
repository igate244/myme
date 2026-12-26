// 残高の推移。金額は全部作りもの。列の名前はマネフォの公式サポートの説明から
import { test } from "node:test";
import assert from "node:assert/strict";
import { MoneyImportError } from "../src/domain/money.ts";
import {
  balanceChange, browserUrl, changeSince, isBalanceCsv, lineScale, mergeBalance, monthEnds, monthsBefore, NO_BALANCE, normalizeBalance, outline, packBalance, parseBalanceCsv, series, spotAt, thin, unpackBalance,
} from "../src/domain/moneyBalance.ts";

const HEAD = '"日付","合計（円）","預金・現金・暗号資産（円）","株式(現物)（円）"';

test("残高のCSVを読む：並びが新しい順でも古い順に。空の欄は0。入出金のCSVとは見出しで分ける", () => {
  const csv = `\uFEFF${HEAD}\n"2026/12/26","1,500","1,000","500"\n"2026/11/30","900","900",""\n`;
  assert.equal(isBalanceCsv(csv), true);
  assert.equal(isBalanceCsv("計算対象,日付,内容,金額（円）,保有金融機関,大項目,中項目,メモ,振替,ID\n"), false);
  assert.deepEqual(parseBalanceCsv(csv), {
    items: ["預金・現金", "株式(現物)"],
    points: [{ date: "2026-11-30", total: 900, values: [900, 0] }, { date: "2026-12-26", total: 1500, values: [1000, 500] }],
  });
  assert.throws(() => parseBalanceCsv("a,b\n1,2"), MoneyImportError);
  assert.throws(() => parseBalanceCsv(`${HEAD}\n2026/13/01,1,1,1`), /2行目/);
  assert.throws(() => parseBalanceCsv(`${HEAD}\n2026/12/01,,1,1`), /2行目/);
  assert.throws(() => parseBalanceCsv(`${HEAD}\n2026/12/01,x,1,1`), /2行目/);
});

test("足し合わせ：同じ日は新しいほう、ほかの日は残る。種類が増えても合う", () => {
  const a = parseBalanceCsv("日付,合計（円）,預金（円）\n2026/01/31,100,100\n2026/02/28,200,200");
  const b = parseBalanceCsv("日付,合計（円）,ポイント（円）,預金（円）\n2026/02/28,250,50,200\n2026/03/31,300,60,240");
  const all = mergeBalance(a, b);
  assert.deepEqual(all.items, ["預金・現金", "ポイント"]);
  assert.deepEqual(all.points.map((p) => [p.date, p.total, ...p.values]), [["2026-01-31", 100, 100, 0], ["2026-02-28", 250, 200, 50], ["2026-03-31", 300, 240, 60]]);
  assert.deepEqual(balanceChange(a, b), { from: "2026-02-28", to: "2026-03-31", count: 2, added: 1, changed: 1 });
  assert.deepEqual(mergeBalance(NO_BALANCE, a), a);
  // しまって出しても同じ。こわれた中身は捨てる
  assert.deepEqual(unpackBalance(normalizeBalance(JSON.parse(JSON.stringify(packBalance(all))))), all);
  assert.deepEqual(unpackBalance(normalizeBalance({ items: ["預金", 3], years: { "2026": "0131:100:100;変;0231:1:1;0301:x", 変: "a" } })).points, [{ date: "2026-01-31", total: 100, values: [100] }]);
  assert.deepEqual(unpackBalance(normalizeBalance(null)), NO_BALANCE);
});

test("来月出し直しても、前に入れた日ごとの記録は消えない", () => {
  const dec = parseBalanceCsv("日付,合計（円）,預金・現金（円）\n2026/12/26,130,130\n2026/12/25,120,120\n2026/11/30,100,100");
  const jan = parseBalanceCsv("日付,合計（円）,預金・現金・暗号資産（円）\n2027/01/03,150,150\n2026/12/31,140,140\n2026/11/30,100,100");
  const all = mergeBalance(dec, jan);
  assert.deepEqual(all.points.map((p) => p.date), ["2026-11-30", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-03"]);
  assert.deepEqual(all.items, ["預金・現金"]);
});

test("何年分でも1つの文書（1MB）に収まる：毎日・10種類・15年", () => {
  const points = Array.from({ length: 365 * 15 }, (_, i) => ({ date: new Date(Date.UTC(2012, 0, 1 + i)).toISOString().slice(0, 10), total: 12_345_678, values: Array.from({ length: 10 }, () => 1_234_567) }));
  assert.ok(JSON.stringify(packBalance({ items: Array.from({ length: 10 }, (_, i) => `種類${i}`), points })).length < 700_000);
});

test("見せ方：何か月前との差・月の終わり・点を減らす", () => {
  const list = series(parseBalanceCsv("日付,合計（円）\n2025/12/20,100\n2026/10/31,500\n2026/11/15,550\n2026/11/30,600\n2026/12/26,900"), null);
  assert.equal(monthsBefore("2026-03-31", 1), "2026-02-28");
  assert.equal(monthsBefore("2026-01-15", 12), "2025-01-15");
  assert.deepEqual(changeSince(list, 1), { diff: 300, from: "2026-11-30" });
  assert.deepEqual(changeSince(list, 12), { diff: 800, from: "2025-12-20" });
  assert.equal(changeSince(list, 5), null, "近くに記録が無ければ出さない");
  assert.equal(spotAt(list, "2020-01-01"), null);
  assert.deepEqual(monthEnds(list).map((s) => [s.date, s.diff]), [["2026-12-26", 300], ["2026-11-30", 100], ["2026-10-31", null], ["2025-12-20", null]]);
  const many = Array.from({ length: 1000 }, (_, i) => ({ date: String(i), value: i }));
  assert.equal(thin(many, 100).length, 100);
  assert.equal(thin(many, 100).at(-1)?.value, 999);
});

test("Android では Chrome を名指しで開き、ほかはふつうのリンク", () => {
  assert.equal(browserUrl("example.com/a", "Mozilla/5.0 (Linux; Android 15)"), "intent://example.com/a#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Fa;end");
  assert.equal(browserUrl("example.com/a", "Mozilla/5.0 (Windows NT 10.0)"), "https://example.com/a");
});

test("線の点：始めの日・月の終わり・最後の日だけにする。目もりは線の動く幅の中に", () => {
  const list = Array.from({ length: 731 }, (_, i) => ({ date: new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10), value: 1_000_000 + i * 100 }));
  const year = outline(list, 12);
  assert.equal(year[0].date, "2026-01-01");
  assert.equal(year[1].date, "2026-01-31");
  assert.equal(year.at(-1)?.date, list.at(-1)?.date);
  // 最後が元日なので、すぐ前の大みそかは使わない（短い角になる）
  assert.equal(year.at(-2)?.date, "2026-11-30");
  assert.equal(year.length, 13);
  assert.equal(outline(list, null).length, 25);
  // 始めの日のすぐあとの月の終わりも使わない
  assert.deepEqual(outline(list.slice(0, 360), 11).slice(0, 2).map((s) => s.date), ["2025-01-26", "2025-02-28"]);
  assert.deepEqual(outline([], 12), []);
  assert.equal(outline(list.slice(-1), 12).length, 1);
  for (const v of [[0], [5_000, 5_000], [-30_000, 80_000], [1_000_000, 1_850_000], [120_000_000, 150_000_000]]) {
    const { lo, hi, ticks } = lineScale(v);
    assert.ok(lo <= Math.min(...v) && hi > Math.max(...v), String(v));
    assert.ok(ticks.length >= 1 && ticks.length <= 5 && ticks.every((t) => t >= lo && t <= hi), `${v} → ${ticks}`);
  }
});
