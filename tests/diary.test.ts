import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTenNikki, mergeImport, sameDay, searchDiary, tagCounts, byMonth } from "../src/domain/diary.ts";

// 10年日記の書き出しと同じ形の、作りものの見本
const SAMPLE = [
  "2026/12/19 令和8年 \n東京都 港区  13℃\n#旅行 #人生\n今日は雨だった。\n夜はカレー。",
  "2026/12/18 令和8年 \n家で作業。",
  "2026/12/18 令和8年 \n#メモ\n同じ日の2件目。",
  "2025/12/19 令和7年 \nnull 新宿区 8℃\n一年前の同じ日。",
  "2024/12/19 令和6年 \n大阪府 大阪市\n#飲み会\n二年前。",
  "2019/04/30 平成31年 \n平成の最後。",
].join("\n================================\n") + "\n================================\n";

test("10年日記：日付・場所・気温・タグ・本文を読む", () => {
  const list = parseTenNikki(SAMPLE, 1000);
  assert.equal(list.length, 6);
  const p = list.find((e) => e.date === "2024-12-19")!;
  assert.equal(p.place, "大阪府 大阪市");
  assert.deepEqual(p.tags, ["飲み会"]);
  assert.equal(p.text, "二年前。");
  const first = list.find((e) => e.date === "2026-12-19")!;
  assert.equal(first.place, "東京都 港区");
  assert.equal(first.temp, 13);
  assert.deepEqual(first.tags, ["旅行", "人生"]);
  assert.equal(first.text, "今日は雨だった。\n夜はカレー。");
  assert.equal(first.source, "10nikki");
  const old = list.find((e) => e.date === "2025-12-19")!;
  assert.equal(old.place, "新宿区");
  assert.equal(old.temp, 8);
  // 同じ日の2件は別の id。古い（書き出しで下にある）ほうが 0
  const same = list.filter((e) => e.date === "2026-12-18").map((e) => [e.id, e.text]);
  assert.deepEqual(same.sort(), [["10n-2026-12-18-0", "#メモ\n同じ日の2件目。".replace("#メモ\n", "")], ["10n-2026-12-18-1", "家で作業。"]].sort());
  assert.equal(list.find((e) => e.date === "2019-04-30")!.text, "平成の最後。");
});

test("取り込み直し：二重にならない・MYMEで直したものは残す・写真は残す", () => {
  const first = parseTenNikki(SAMPLE, 1);
  const a = mergeImport([], first);
  assert.equal(a.added, 6);
  const again = mergeImport(a.next, parseTenNikki(SAMPLE, 2));
  assert.equal(again.added + again.updated, 0);
  assert.equal(again.next.length, 6);
  const edited = a.next.map((e) => (e.date === "2026-12-19" ? { ...e, text: "直した", edited: true } : e.date === "2019-04-30" ? { ...e, photos: ["p1"] } : e));
  const changed = SAMPLE.replace("平成の最後。", "平成の最後！").replace("夜はカレー。", "夜はうどん。");
  const b = mergeImport(edited, parseTenNikki(changed, 3));
  assert.equal(b.kept, 1);
  assert.equal(b.updated, 1);
  assert.equal(b.next.find((e) => e.date === "2026-12-19")!.text, "直した");
  const h = b.next.find((e) => e.date === "2019-04-30")!;
  assert.equal(h.text, "平成の最後！");
  assert.deepEqual(h.photos, ["p1"]);
});

test("同じ日・探す・タグ・月ごと", () => {
  const list = parseTenNikki(SAMPLE, 1);
  assert.deepEqual(sameDay(list, "2027-12-19").map((e) => e.date), ["2026-12-19", "2025-12-19", "2024-12-19"]);
  assert.deepEqual(searchDiary(list, "同じ 日", null).map((e) => e.date), ["2026-12-18", "2025-12-19"]);
  assert.deepEqual(searchDiary(list, "", "旅行").map((e) => e.date), ["2026-12-19"]);
  assert.deepEqual(searchDiary(list, "港区", null).map((e) => e.date), ["2026-12-19"]);
  assert.equal(tagCounts(list)[0].count, 1);
  assert.deepEqual([...byMonth(list).keys()].sort(), ["2019-04", "2024-12", "2025-12", "2026-12"]);
});

test("写真の id：大きい写真と小さい写真", async () => {
  const { splitPhoto, joinPhoto } = await import("../src/domain/photos.ts");
  assert.deepEqual(splitPhoto("A|B"), { full: "A", thumb: "B" });
  assert.deepEqual(splitPhoto("A"), { full: "A", thumb: null });
  assert.equal(joinPhoto("A", "B"), "A|B");
});
