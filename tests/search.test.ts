import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDocs, findDocs, fold, hasWords, snippet, splitHits, wordsOf, type SearchSource } from "../src/domain/search.ts";
import { emptySelfQA } from "../src/domain/selfQA.ts";

const src = (over: Partial<SearchSource> = {}): SearchSource => ({
  todos: [], life: [], growth: [], works: [], people: [{ id: "self", name: "自分" }, { id: "c", name: "太郎" }], buckets: [], letters: [], qa: emptySelfQA(), favorites: [], strategies: [], profile: null, inputs: {}, books: [], ...over,
});
const keys = (s: SearchSource, q: string): string[] => findDocs(buildDocs(s), wordsOf(q)).map((d) => d.key);

test("検索：ひらがな・カタカナ、全角・半角、大文字・小文字を区別しない。文字数は変わらない", () => {
  assert.equal(fold("ＡＢＣ ラーメン Abc"), "abc らーめん abc");
  const t = "きのうはラーメンをＴＡＢＥた";
  assert.equal(fold(t).length, t.length);
  assert.deepEqual(wordsOf("　らーめん  ラーメン tabe "), ["らーめん", "tabe"]);
});

test("検索：当たった所に印、長い文はそのまわりだけ", () => {
  assert.deepEqual(splitHits("朝ラーメン夜らーめん", ["らーめん"]), [
    { text: "朝", hit: false }, { text: "ラーメン", hit: true }, { text: "夜", hit: false }, { text: "らーめん", hit: true },
  ]);
  assert.deepEqual(splitHits("", ["あ"]), [{ text: "", hit: false }]);
  const s = snippet(`${"あ".repeat(200)}海${"い".repeat(200)}`, ["海"]);
  assert.ok(s.startsWith("…") && s.endsWith("…") && s.includes("海") && s.length < 120);
  assert.equal(snippet("短い", ["海"]), "短い");
});

test("検索：全部の種類から見つかる。種類の名前では当たらない", () => {
  const qa = { ...emptySelfQA(), values: ["海", "家族"], answers: { l1: { mine: "海で泳ぐ" } }, collection: [{ id: "k", cat: "music", title: "海の歌", createdAt: 1 }] };
  const s = src({
    todos: [{ id: "t1", title: "海の道具を買う", createdAt: 1, doneAt: "2026-01-02" }, { id: "t2", title: "海の予約", createdAt: 2 }],
    life: [{ id: "l", userId: "u", date: "2020-01-01", title: "引っ越し", detail: "海の近くへ", tags: [], createdAt: 0 }],
    growth: [{ id: "g", childId: "c", date: "2021-01-01", content: "はじめての海", tags: [], createdAt: 0 }],
    buckets: [{ id: "b", userId: "u", title: "家族旅行", status: "want", category: "", checklist: [{ id: "x", label: "海の宿を探す", isDone: false }], createdAt: 0 }],
    letters: [{ id: "m", userId: "u", title: "手紙", content: "海に行こう", category: "message", forWho: "太郎", date: "2022-01-01", createdAt: 0 }, { id: "n", userId: "u", title: "海の資産", content: "", category: "asset", date: "2022-01-01", createdAt: 0 }],
    favorites: [{ id: "f", userId: "u", genreId: "x", feeling: "dislike", title: "夏の海", level: 1, points: [], createdAt: 0, updatedAt: 0 }],
    profile: { id: "p", name: "", fuel: "海を見る" },
    inputs: { "2026-01-01": "海の映画" },
    books: [{ id: "r", title: "海の本", kind: "book", authors: [], finishes: [{ date: "2025-01-01" }, { date: "2026-03-03" }], tags: [], quotes: [] }],
    qa,
  });
  assert.deepEqual(keys(s, "海"), ["todo-t2", "todo-t1", "growth-g", "life-l", "input-2026-01-01", "book-r", "bucket-b", "values", "q-l1", "liked-k", "dislike-f", "letter-m", "profile-fuel"]);
  assert.equal(buildDocs(s).find((d) => d.key === "book-r")?.target.id, "2026-03-03");
  assert.deepEqual(keys(s, "たろう"), []);
  assert.deepEqual(keys(s, "太郎 海"), ["growth-g", "letter-m"]); // 子どもの名前・宛先でも探せる
  assert.deepEqual(keys(s, "苦手なもの"), []);
  assert.deepEqual(keys(s, " "), []);
});

test("ANDは全部ふくむもの、ORはどれかふくむもの。全角スペース・かなの違いも同じに扱う", () => {
  const ws = wordsOf("公園　カレー");
  assert.equal(hasWords("公園でかれーを食べた", ws, "all"), true);
  assert.equal(hasWords("公園に行った", ws, "all"), false);
  assert.equal(hasWords("公園に行った", ws, "any"), true);
  assert.equal(hasWords("家にいた", ws, "any"), false);
  assert.equal(hasWords("家にいた", [], "any"), true);
});
