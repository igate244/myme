import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSelfQA, emptySelfQA, boxProgress, toggleValue, raiseValue, lowerValue, favoritesToCollection, draftAnswers, summarize, QUESTIONS } from "../src/domain/selfQA.ts";
import type { DiaryEntry, FavoriteItem } from "../src/domain/models.ts";

const entry = (date: string, text: string): DiaryEntry => ({ id: date, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 }) as DiaryEntry;

test("normalize と 進み具合", () => {
  const qa = normalizeSelfQA({ answers: { l1: { mine: "釣り" }, l2: { ai: "漫画" }, x: {} }, values: ["家族", "家族", "自由"], collection: [{ id: "a", cat: "music", title: "曲" }, { title: "" }] });
  assert.deepEqual(Object.keys(qa.answers).sort(), ["l1", "l2"]);
  assert.deepEqual(qa.values, ["家族", "自由"]);
  assert.equal(qa.collection.length, 1);
  const p = boxProgress(qa, "likes");
  assert.equal(p.answered, 1);
  assert.equal(p.drafts, 1);
  assert.equal(p.total, QUESTIONS.filter((q) => q.box === "likes").length);
});

test("価値観：10個まで、押し直しで外す、順番を上げ下げ", () => {
  let v: string[] = [];
  for (const w of "abcdefghijk".split("")) v = toggleValue(v, w);
  assert.equal(v.length, 10);
  assert.ok(!v.includes("k"));
  v = ["a", "c", "d", "e"];
  assert.deepEqual(toggleValue(["a", "b", "c", "d", "e"], "b"), v);
  assert.deepEqual(raiseValue(v, "d"), ["a", "d", "c", "e"]);
  assert.deepEqual(raiseValue(v, "a"), v);
  assert.deepEqual(lowerValue(v, "a"), ["c", "a", "d", "e"]);
  assert.deepEqual(lowerValue(v, "e"), v);
});

test("前の好きなものをコレクションへ（同じ名前・苦手はとばす）", () => {
  const f = (title: string, genreId: string, feeling: "like" | "dislike" = "like"): FavoriteItem => ({ id: title, userId: "u", genreId, feeling, title, level: 2, points: [], createdAt: 0, updatedAt: 0 });
  let n = 0;
  const out = favoritesToCollection([f("A", "artist"), f("B", "manga"), f("C", "artist", "dislike"), f("A", "artist"), f("D", "custom")], [], () => `id${n++}`, 1);
  assert.deepEqual(out.map((c) => `${c.cat}:${c.title}`), ["music:A", "books:B", "other:D"]);
});

test("下書き：空いている質問だけ、自分の答えは残す", async () => {
  const qa = emptySelfQA();
  qa.answers.l1 = { mine: "釣り" };
  let sent = "";
  const ask = async (parts: Array<{ text: string } | { inline_data: unknown }>): Promise<string> => {
    sent = (parts[0] as { text: string }).text;
    return JSON.stringify({ answers: { l1: "上書きしない", l2: "漫画の話" } });
  };
  const out = await draftAnswers(ask, [entry("2026-01-01", "今日は一日中漫画を読んでいた。")], qa, "2026-12-20");
  assert.ok(!sent.includes("- l1:"));
  assert.equal(out.answers.l1.mine, "釣り");
  assert.equal(out.answers.l1.ai, undefined);
  assert.equal(out.answers.l2.ai, "漫画の話");
  assert.equal(out.draftDate, "2026-12-20");
});

test("まとめ：答えが少ないと断る、あればまとめる", async () => {
  const ask = async (): Promise<string> => JSON.stringify({ summary: "動く人\n好き：漫画" });
  await assert.rejects(summarize(ask, emptySelfQA(), "2026-12-20"));
  const qa = emptySelfQA();
  qa.answers.l1 = { mine: "釣り" };
  qa.answers.t1 = { ai: "直感" };
  qa.values = ["家族"];
  const out = await summarize(ask, qa, "2026-12-20");
  assert.equal(out.summary, "動く人\n好き：漫画");
  assert.equal(out.summaryMine, false);
});

test("見直し：今の答えを下地に、直したところだけ自分の答えにして日付つきで残す", async () => {
  const { applyReview, pastAnswers, dayBeforeBirthday, normalizeSelfQA, emptySelfQA } = await import("../src/domain/selfQA.ts");
  const qa = { ...emptySelfQA(), answers: { l1: { mine: "寝る" }, l2: { ai: "仕事の話" } }, values: ["家族"] };
  const a = applyReview(qa, { l1: "寝る", l2: "仕事の話", l3: "" }, "2026-12-21", "定期更新");
  assert.equal(a.answers.l2.mine, undefined); // 下地のAI下書きを触らなければ下書きのまま
  assert.equal(a.history?.length, 1);
  assert.equal(a.history?.[0].reason, "定期更新");
  assert.deepEqual(a.history?.[0].answers.l2, { text: "仕事の話", ai: true });
  const b = applyReview(a, { l1: "子どもと公園", l2: "仕事の話" }, "2027-06-01", "転職した");
  assert.equal(b.answers.l1.mine, "子どもと公園");
  assert.equal(b.history?.length, 2);
  assert.deepEqual(pastAnswers(b, "l1", "2027-06-01").map((x) => x.text), ["寝る"]);
  // 同じ日に残し直すと入れかわる
  assert.equal(applyReview(b, { l1: "読書" }, "2027-06-01", "やっぱり").history?.length, 2);
  // 読み直しても残る
  assert.equal(normalizeSelfQA(JSON.parse(JSON.stringify(b))).history?.[1].reason, "転職した");
  assert.equal(dayBeforeBirthday("1992-03-01"), "02-28");
  assert.equal(dayBeforeBirthday("1992-01-01"), "12-31");
  assert.equal(dayBeforeBirthday("1992-07-15"), "07-14");
});

test("見直しのToDo：誕生日の前の日に毎年。もうあれば足さない", async () => {
  const { coreReviewTodo } = await import("../src/domain/todos.ts");
  const t = coreReviewTodo("07-14", "2026-12-21", [], () => "x");
  assert.ok(t);
  assert.equal(t.due, "2027-07-14");
  assert.equal(t.link, "coreReview");
  assert.deepEqual(t.repeat, { kind: "year", md: "07-14" });
  assert.equal(coreReviewTodo("07-14", "2026-12-21", [t], () => "y"), null);
  assert.equal(coreReviewTodo(null, "2026-12-21", [], () => "y"), null);
});
