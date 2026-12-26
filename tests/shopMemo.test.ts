import assert from "node:assert/strict";
import { test } from "node:test";
import { fullest, joinMemo, NO_MEMO, normalizeShopMemo, undoable, undoMemo, writeMemo } from "../src/domain/shopMemo";
import { dragPosition, homePhotoScale, normalizeHomePhoto } from "../src/domain/homePhoto";

test("買い物メモ：足しただけなら前の中身は残さない。消したら、書き始めたときの中身を残す", () => {
  const a = writeMemo(NO_MEMO, "", "", "牛乳\n卵", 1);
  assert.deepEqual(a, { text: "牛乳\n卵", updatedAt: 1 });
  const b = writeMemo(a, a.text, a.text, "牛乳 2本\n卵\nパン", 2);
  assert.equal(b.before, undefined);
  // 1文字ずつ消していっても、残るのは書き始めの中身
  const c = writeMemo(b, b.text, b.text, "牛乳 2本", 3);
  const d = writeMemo(c, b.text, "牛乳 2本", "", 4);
  assert.deepEqual(d, { text: "", updatedAt: 4, before: { text: "牛乳 2本\n卵\nパン", at: 4 } });
  // 空のところに書き足しても、前の中身は残っている。戻すと、いま書いてある行も残る
  const e = writeMemo(d, "", "", "洗剤", 5);
  assert.equal(undoable(e, e.text)?.text, "牛乳 2本\n卵\nパン");
  const f = writeMemo(e, "洗剤", "洗剤", undoMemo(e.before!.text, e.text), 6);
  assert.equal(f.text, "牛乳 2本\n卵\nパン\n洗剤");
  assert.equal(undoable(f, f.text), undefined);
  // 言い直しただけでは、消す前の中身を書きかえない
  assert.equal(writeMemo(e, "洗剤", "洗剤", "石けん", 7).before?.text, "牛乳 2本\n卵\nパン");
  assert.equal(writeMemo(f, f.text, f.text, f.text, 7), f);
});

test("買い物メモ：書き足してから全部消しても、書き足した分ごと戻せる", () => {
  const steps = ["牛乳", "牛乳\n卵", "牛乳\n卵 10個入り", ""];
  let start = "牛乳";
  steps.forEach((v, i) => (start = fullest(start, steps[i - 1] ?? "牛乳", v)));
  assert.equal(start, "牛乳\n卵 10個入り");
  // 1文字ずつ消す
  let one = "牛乳\n卵";
  for (let v = one; v; v = v.slice(0, -1)) one = fullest(one, v, v.slice(0, -1));
  assert.equal(one, "牛乳\n卵");
  // 書き直してから、たくさん足して、まとめて消す
  assert.equal(fullest("牛乳", "豆乳\n卵\nパン\n洗剤\nラップ", ""), "豆乳\n卵\nパン\n洗剤\nラップ");
});

test("買い物メモ：書いている間にほかの端末で足された行は消さない", () => {
  assert.equal(joinMemo("牛乳", "牛乳\n卵", "牛乳\nパン"), "牛乳\n卵\nパン");
  assert.equal(joinMemo("牛乳", "", "牛乳\nパン"), "パン");
  assert.equal(joinMemo("牛乳", "牛乳", "パン"), "パン");
  assert.equal(joinMemo("牛乳", "卵", "牛乳"), "卵");
});

test("読めない形は空のメモ・写真なし", () => {
  for (const v of [null, undefined, 3, "x", [], { text: 1, before: { text: " " } }]) assert.deepEqual(normalizeShopMemo(v), NO_MEMO);
  for (const v of [null, {}, { id: "" }, "x"]) assert.equal(normalizeHomePhoto(v), null);
  assert.deepEqual(normalizeHomePhoto({ id: "a", x: 400, y: "?" }), { id: "a", x: 100, y: 35 });
});

test("ホームの写真：はみ出している向きにだけ動き、はしで止まる", () => {
  const box = { width: 360, height: 226 };
  const tall = { width: 900, height: 1200 }; // 360×480 で出る。上下に254px はみ出す
  assert.deepEqual(dragPosition({ x: 50, y: 50 }, 80, -127, box, tall), { x: 50, y: 100 });
  assert.deepEqual(dragPosition({ x: 50, y: 50 }, 0, 63.5, box, tall), { x: 50, y: 25 });
  assert.deepEqual(dragPosition({ x: 50, y: 50 }, 0, 9999, box, tall), { x: 50, y: 0 });
  const wide = { width: 2000, height: 500 };
  assert.equal(dragPosition({ x: 50, y: 35 }, -100, 50, box, wide).y, 35);
  assert.ok(dragPosition({ x: 50, y: 35 }, -100, 50, box, wide).x > 50);
  assert.equal(homePhotoScale({ width: 1200, height: 1600 }), 1);
  assert.equal(homePhotoScale({ width: 2880, height: 3840 }), 0.5);
  assert.equal(homePhotoScale({ width: 8600, height: 1720 }), 0.5);
});
