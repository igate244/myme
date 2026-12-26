import assert from "node:assert/strict";
import { test } from "node:test";
import { firstLine, homeHero } from "../src/domain/homeHero";
import type { DiaryEntry } from "../src/domain/models";

const e = (date: string, text: string, photos?: string[], createdAt = 1): DiaryEntry => ({ id: `${date}-${createdAt}`, date, text, tags: [], photos, createdAt, updatedAt: createdAt }) as DiaryEntry;
const T = "2026-12-26";

test("今日の写真があれば今日の写真。動画は後ろ", () => {
  const h = homeHero([e(T, "海", ["video:v", "a|b"]), e(T, "夜", ["c"], 2), e("2021-12-26", "雪", ["x"])], T);
  assert.deepEqual(h.photos, ["a|b", "c", "video:v"]);
  assert.equal(h.old, false);
  assert.equal(h.written.length, 2);
});

test("今日の写真が無ければ、写真のあるいちばん新しい同じ日", () => {
  const list = [e("2025-12-26", "写真なし"), e("2021-12-26", "雪", ["x", "y"]), e("2019-12-26", "昔", ["z"]), e("2025-12-25", "前の日", ["n"]), e("2027-12-26", "先", ["f"])];
  const h = homeHero(list, T);
  assert.equal(h.memory?.date, "2021-12-26");
  assert.deepEqual(h.photos, ["x", "y"]);
  assert.equal(h.old, true);
  assert.equal(h.written.length, 0);
  assert.deepEqual(homeHero([e(T, "書いた"), ...list], T).photos, ["x", "y"]);
});

test("写真のある年が無ければ言葉だけ、何も無ければ空", () => {
  assert.equal(homeHero([e("2020-12-26", " "), e("2018-12-26", "文だけ")], T).memory?.date, "2018-12-26");
  assert.deepEqual(homeHero([], T), { written: [], memory: null, photos: [], old: true });
});

test("始めの1行", () => {
  assert.equal(firstLine("\n　\n 朝は雨\n夜は晴れ"), "朝は雨");
  assert.equal(firstLine(""), "");
});
