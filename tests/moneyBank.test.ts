// 銀行口座の残高を明細から出す。名前も金額も全部作りもの
import { test } from "node:test";
import assert from "node:assert/strict";
import type { MoneyRow } from "../src/domain/money.ts";
import { bankAccounts, bankBook, bankLine, bankTotal, dropAnchor, normalizeAnchors, setAnchor } from "../src/domain/moneyBank.ts";

const row = (date: string, amount: number, bank = "あ銀行", skip = false): MoneyRow => ({ id: `${date}${amount}${bank}`, date, name: "x", amount, bank, cat: "未分類", ...(skip ? { skip: true as const } : {}) });
const at = (list: { date: string; value: number }[], date: string): number | undefined => list.find((s) => s.date === date)?.value;

test("入れた残高から、前にもあとにも計算する（計算対象外の行も数える）", () => {
  const rows = [row("2026-01-05", 100), row("2026-01-10", -30, "あ銀行", true), row("2026-01-20", 500), row("2026-01-08", -999, "いカード")];
  const { spots, cut } = bankLine(rows, "あ銀行", [{ date: "2026-01-12", balance: 1000 }], "2026-01-25");
  assert.equal(cut, null);
  assert.deepEqual([spots[0].date, spots.at(-1)?.date, spots.length], ["2026-01-05", "2026-01-25", 21]);
  assert.deepEqual(["2026-01-05", "2026-01-09", "2026-01-10", "2026-01-12", "2026-01-19", "2026-01-20", "2026-01-25"].map((d) => at(spots, d)), [1030, 1030, 1000, 1000, 1000, 1500, 1500]);
});

test("入れ直したら、その日から新しい残高に合わせる。前の分は変わらない", () => {
  const rows = [row("2026-01-05", 100), row("2026-02-05", 100)];
  const one = setAnchor({}, "あ銀行", { date: "2026-01-10", balance: 1000 });
  const two = setAnchor(one, "あ銀行", { date: "2026-02-10", balance: 1050 });
  const { spots } = bankLine(rows, "あ銀行", two["あ銀行"], "2026-02-12");
  assert.deepEqual(["2026-01-05", "2026-02-09", "2026-02-10", "2026-02-12"].map((d) => at(spots, d)), [1000, 1100, 1050, 1050]);
  assert.deepEqual(setAnchor(two, "あ銀行", { date: "2026-02-10", balance: 7 })["あ銀行"].map((a) => a.balance), [1000, 7]);
  assert.deepEqual(dropAnchor(two, "あ銀行", "2026-02-10"), one);
  assert.deepEqual(dropAnchor(one, "あ銀行", "2026-01-10"), {});
});

test("さかのぼってマイナスになる所から前は出さない", () => {
  const rows = [row("2026-01-01", -10), row("2026-01-05", 5000), row("2026-01-09", -100)];
  const { spots, cut } = bankLine(rows, "あ銀行", [{ date: "2026-01-10", balance: 200 }], "2026-01-10");
  assert.equal(cut, "2026-01-05");
  assert.deepEqual([spots[0], spots.at(-1)?.value], [{ date: "2026-01-05", value: 300 }, 200]);
  // 残高を入れたあとのマイナスは、そのまま出す
  assert.equal(bankLine([...rows, row("2026-01-12", -500)], "あ銀行", [{ date: "2026-01-10", balance: 200 }], "2026-01-12").spots.at(-1)?.value, -300);
});

test("合計は、口座がそろっている期間だけ", () => {
  const rows = [row("2026-01-01", 10), row("2026-01-03", 10, "う銀行"), row("2026-01-05", 1, "いカード")];
  const book = bankBook(rows, { あ銀行: [{ date: "2026-01-04", balance: 100 }], う銀行: [{ date: "2026-01-05", balance: 50 }] });
  assert.deepEqual(book.items.map((x) => [x.name, x.spots[0].date, x.spots.at(-1)?.date]), [["あ銀行", "2026-01-01", "2026-01-05"], ["う銀行", "2026-01-03", "2026-01-05"]]);
  assert.deepEqual(book.total, [{ date: "2026-01-03", value: 150 }, { date: "2026-01-04", value: 150 }, { date: "2026-01-05", value: 150 }]);
  assert.deepEqual(bankTotal([]), []);
  assert.deepEqual(bankBook(rows, {}).total, []);
  assert.deepEqual(bankBook(rows, { 無い銀行: [{ date: "2026-01-04", balance: 1 }] }).total, []);
});

test("銀行らしい口座だけ先に見せる。保存したものは読めるものだけ", () => {
  const list = bankAccounts([row("2020-01-01", 1, "むかし銀行"), row("2026-01-01", 1), row("2026-02-01", 1), row("2026-01-02", -1, "いカード")]);
  assert.deepEqual(list.map((a) => [a.bank, a.likely]), [["あ銀行", true], ["いカード", false], ["むかし銀行", false]]);
  assert.deepEqual([list[0].first, list[0].last], ["2026-01-01", "2026-02-01"]);
  assert.deepEqual(normalizeAnchors({ あ銀行: [{ date: "2026-02-01", balance: 2 }, { date: "2026-01-01", balance: 1 }, { date: "x", balance: 1 }, { date: "2026-03-01", balance: "9" }], い: [], う: 3 }), { あ銀行: [{ date: "2026-01-01", balance: 1 }, { date: "2026-02-01", balance: 2 }] });
});
