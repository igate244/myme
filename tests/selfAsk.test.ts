import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSelfContext, gatherDiary, askSelf, estimateSelfAsk, type SelfData } from "../src/domain/selfAsk.ts";
import { emptySelfQA } from "../src/domain/selfQA.ts";
import type { DiaryEntry } from "../src/domain/models.ts";

const entry = (id: string, date: string, text: string): DiaryEntry => ({ id, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 }) as DiaryEntry;

const data = (): SelfData => {
  const qa = emptySelfQA();
  qa.answers.l1 = { mine: "釣り" };
  qa.answers.l2 = { ai: "漫画の話" };
  qa.values = ["家族", "自由"];
  qa.collection = [{ id: "c", cat: "books", title: "スラムダンク", createdAt: 0 }];
  return {
    today: "2026-12-20",
    profile: null,
    qa,
    books: [{ id: "b", title: "本A", kind: "book", authors: ["作者X"], finishes: [{ date: "2026-03-01" }], score: 90, tags: [], quotes: [] }],
    readingByDate: { "2026-03-01": "『本A』" },
    inputs: {},
    ratings: { "2026-12-01": 1 },
    body: [],
    todos: [{ id: "t", title: "灯油", createdAt: 0, important: true }],
    buckets: [],
    letters: [],
    lifeLogs: [{ id: "l", userId: "u", date: "2020-04-01", title: "転職", tags: [], createdAt: 0 }],
    strategies: [],
    family: [{ id: "f", name: "子", order: 0, birthDate: "2018-05-10", role: "child" }],
  };
};

test("資料：じぶん・読書・年表・ToDo が入る。AIの下書きは未確認と書く", () => {
  const c = buildSelfContext(data());
  assert.match(c, /休みの日に一番やりたいことは？ → 釣り/);
  assert.match(c, /漫画の話（AIが日記から推測した下書き。本人は未確認）/);
  assert.match(c, /1\.家族 2\.自由/);
  assert.match(c, /本・漫画：スラムダンク/);
  assert.match(c, /\[本\]本A／作者X／90点／読了2026-03-01/);
  assert.match(c, /2020-04-01 転職/);
  assert.match(c, /灯油【重要】/);
  assert.match(c, /子（子ども、2018-05-10生まれ）/);
});

test("日記を集める：言葉で少ししか見つからなければ満遍なく足す", () => {
  const es = Array.from({ length: 200 }, (_, i) => entry(`e${i}`, `20${String(10 + Math.floor(i / 20)).padStart(2, "0")}-01-${String((i % 20) + 1).padStart(2, "0")}`, i === 5 ? "本を読んだ日。とても長い日記です" : "なんでもない一日。".repeat(5)));
  const got = gatherDiary(es, ["本"], {}, 5000);
  assert.ok(got.length > 10, String(got.length));
  assert.ok(got.some((e) => e.id === "e5"));
});

test("ふつう：資料と日記を渡して答える。熟考：上位モデルで", async () => {
  const es = [entry("a", "2026-01-01", "釣りに行った。最高だった")];
  const calls: Array<{ text: string; model?: string }> = [];
  const ask = async (parts: Array<{ text: string } | { inline_data: unknown }>, o?: { model?: string }): Promise<string> => {
    const text = (parts[0] as { text: string }).text;
    calls.push({ text, model: o?.model });
    if (text.includes("探します")) return JSON.stringify({ keywords: ["釣り"] });
    return JSON.stringify({ answer: "釣りが好き", dates: ["2026-01-01", "1999-01-01"] });
  };
  const inp = { question: "何が好き？", context: buildSelfContext(data()), entries: es, idx: {}, notes: {}, today: "2026-12-20" };
  const r = await askSelf(ask, inp, "normal");
  assert.equal(r.answer, "釣りが好き");
  assert.deepEqual(r.dates, ["2026-01-01"]);
  assert.match(calls.at(-1)!.text, /スラムダンク/);
  assert.match(calls.at(-1)!.text, /釣りに行った/);
  assert.equal(calls.at(-1)!.model, undefined);
  const d = await askSelf(ask, inp, "deep");
  assert.equal(d.mode, "deep");
  assert.equal(calls.at(-1)!.model, "pro");
  const est = estimateSelfAsk(30000, es, {}, "deep");
  assert.ok(est.yen > estimateSelfAsk(30000, es, {}, "normal").yen);
});

test("normalizeSelfAskRecord: 過去の質問を読み直せる", async () => {
  const { normalizeSelfAskRecord, sortSelfAsk } = await import("../src/domain/selfAsk");
  const r = normalizeSelfAskRecord({ id: "q1", q: "好きな本は？", at: "2026-12-20", createdAt: "2026-12-20T10:00:00Z", answer: "本です", dates: ["2026-12-01", 3], mode: "deep", diaryCount: 4, usage: { input: 1000, output: 200, yen: 0.4 }, estimate: 20 });
  assert.ok(r);
  assert.deepEqual(r.dates, ["2026-12-01"]);
  assert.equal(r.mode, "deep");
  assert.equal(r.usage?.yen, 0.4);
  assert.equal(r.estimate, 20);
  assert.equal(normalizeSelfAskRecord({ q: "", answer: "x" }), null);
  const old = normalizeSelfAskRecord({ q: "古い", at: "2026-12-19", answer: "a" });
  assert.ok(old && !old.usage && old.createdAt.startsWith("2026-12-19"));
  assert.deepEqual(sortSelfAsk([r, old]).map((x) => x.q), ["古い", "好きな本は？"]);
});
