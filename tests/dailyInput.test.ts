import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeInputs, splitInput, matchCollection, inputStats, statsHint, withDayNotes } from "../src/domain/dailyInput.ts";
import type { DiaryEntry } from "../src/domain/models.ts";

test("区切り・正規化", () => {
  assert.deepEqual(splitInput("『鬼滅の刃』、曲A / 映画B"), ["鬼滅の刃", "曲A", "映画B"]);
  assert.deepEqual(normalizeInputs({ "2026-12-20": " 本 ", bad: "x", "2026-12-21": "" }), { "2026-12-20": "本" });
});

test("好きなもの一覧と照らす", () => {
  const col = [{ id: "1", cat: "music", title: "ミスチル", createdAt: 0 }, { id: "2", cat: "books", title: "スラムダンク", createdAt: 0 }];
  assert.deepEqual(matchCollection("ミスチルの新曲、映画", col).map((c) => c.id), ["1"]);
  assert.deepEqual(matchCollection("何もなし", col), []);
});

test("調子と並べて数える", () => {
  const inputs = { "2026-12-01": "曲A、本B", "2026-12-02": "曲A", "2026-12-03": "本B", "2026-12-04": "曲A" };
  const ratings = { "2026-12-01": 1, "2026-12-02": 1, "2026-12-03": 3 };
  const s = inputStats(inputs, ratings);
  assert.equal(s.days, 4);
  assert.deepEqual(s.low.map((x) => `${x.title}${x.count}`), ["曲A2", "本B1"]);
  assert.deepEqual(s.high.map((x) => x.title), ["本B"]);
  assert.equal(s.all[0].title, "曲A");
  assert.equal(s.all[0].count, 3);
  assert.match(statsHint(s), /いまいちの日に手に取ったもの：曲A（2回）/);
  assert.equal(statsHint(inputStats({}, {})), "");
});

test("日記に聞く用に足す", () => {
  const e = { id: "a", date: "2026-12-01", text: "日記", tags: [], source: "myme", createdAt: 0, updatedAt: 0 } as DiaryEntry;
  const out = withDayNotes([e], { "2026-12-01": "曲A", "2026-12-05": "本B" }, { "2026-12-01": 1 });
  assert.equal(out[0].text, "日記\n（インプット：曲A／調子：いまいち）");
  assert.equal(out[1].date, "2026-12-05");
  assert.match(out[1].text, /本B/);
});
