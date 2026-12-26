import { test } from "node:test";
import assert from "node:assert/strict";
import { USUAL_MODEL } from "../src/domain/aiPrice.ts";
import type { Ask } from "../src/domain/aiDiary.ts";
import { emptyRecords, fitLines } from "../src/domain/askRecords.ts";
import { askSelf, estimateSelfAsk, gatherDiary, normalizeSelfAskRecord, openAsk, parsePick, plainPick, sortSelfAsk, type AskPick } from "../src/domain/selfAsk.ts";
import { entry, fullRecords, TODAY } from "./askFixture.ts";

const nothing = { dates: [], ids: [], words: [], periods: [], days: false, money: null, events: [] };
/** 1回目（選ぶ）に pick、2回目（答える）に answer を返す、にせのAI */
const fake = (pick: unknown, answer: unknown): { ask: Ask; calls: Array<{ text: string; model?: string; system?: string }> } => {
  const calls: Array<{ text: string; model?: string; system?: string }> = [];
  return {
    calls,
    ask: async (parts, o) => {
      calls.push({ text: (parts[0] as { text: string }).text, model: o?.model, system: o?.system });
      const x = calls.length === 1 ? pick : answer;
      return typeof x === "string" ? x : JSON.stringify(x);
    },
  };
};

test("選ぶ→答える：軽いモデルに目次、普通のモデルに選んだ中身。知らない日付は外す", async () => {
  const book = openAsk(fullRecords());
  const { ask, calls } = fake({ ...nothing, dates: ["2026-08-13", "1999-01-01"], ids: ["b1"] }, { answer: "海に行ったよ", dates: ["2026-08-13", "1999-01-01"] });
  const r = await askSelf(ask, { question: "夏に何した？", book }, "normal");
  assert.equal(r.answer, "海に行ったよ");
  assert.deepEqual(r.dates, ["2026-08-13"]);
  assert.deepEqual(calls.map((c) => c.model), ["lite", undefined]);
  assert.match(calls[0].text, /【2026-08】\n13 要約の印/); // 目次は要約
  assert.doesNotMatch(calls[0].text, /家族で海へ出発/);
  assert.match(calls[1].text, /家族で海へ出発/); // 答えるときは本文
  assert.match(calls[1].text, /感想の印/);
  assert.match(r.seen ?? "", /全種類の要約、日記\d件、本1件/);
});

test("質問はいちばん最後。質問が変わっても、目次の書き出しは同じ（自動の割引が当たりやすい形）", async () => {
  const book = openAsk(fullRecords());
  const [a, b] = [fake(nothing, { answer: "x" }), fake(nothing, { answer: "x" })];
  await askSelf(a.ask, { question: "一つ目の質問", book }, "normal");
  await askSelf(b.ask, { question: "ちがう質問", book: openAsk(fullRecords()) }, "normal");
  const head = a.calls[0].text.split("――目次はここまで――")[0];
  assert.ok(b.calls[0].text.startsWith(head));
  assert.doesNotMatch(head, /一つ目の質問|2026-12-26/);
  for (const c of a.calls) assert.match(c.text, /質問：一つ目の質問$/);
});

test("お金：選んだ明細の合計はアプリが入れ、記録に無い金額には断りを付ける", async () => {
  const book = openAsk(fullRecords());
  const pick = { ...nothing, money: { items: [], names: [], dir: "out" }, events: [{ title: "海", from: "2026-08-13", to: "2026-08-15" }] };
  const { ask, calls } = fake(pick, { answer: "旅行は[[合計1]]だったよ", dates: [], sums: [{ label: "海の旅行", ids: ["m1"] }] });
  const r = await askSelf(ask, { question: "夏の旅行でいくら使った？", book }, "normal");
  assert.equal(r.answer, "旅行は62,000円だったよ");
  assert.deepEqual(r.sums, ["海の旅行：明細1件で62,000円"]);
  assert.equal(r.doubt, undefined);
  assert.match(calls[1].text, /家族で海へ出発/); // 出来事の日の日記も一緒に読む
  assert.match(calls[1].system ?? "", /差し引き・黒字・赤字・残りは言わない/);
  const bad = await askSelf(fake(pick, { answer: "合わせて98,765円", dates: [] }).ask, { question: "いくら？", book }, "normal");
  assert.match(bad.doubt ?? "", /98,765円は、渡した記録に同じ数字が無い/);
});

test("出費が多かった月は、その月の日記の要約と、大きい出費の日の日記も渡す", async () => {
  const book = openAsk(fullRecords());
  const { ask, calls } = fake({ ...nothing, money: { items: [], names: [], dir: "out" }, periods: [{ from: "2026-01-01", to: "2026-12-31" }] }, { answer: "8月" });
  await askSelf(ask, { question: "出費が多かった月に何があった？", book }, "normal");
  assert.match(calls[1].text, /出費が多かった月の、日記の要約\n【2026-08】/);
  assert.match(calls[1].text, /家族で海へ出発/);
});

test("お金の記録がまだ無い・読めなかったときは、そう伝える", async () => {
  const pick = { ...nothing, money: { items: [], names: [], dir: "out" } };
  const none = fake(pick, { answer: "まだ無いよ" });
  const r = await askSelf(none.ask, { question: "いくら使った？", book: openAsk({ ...emptyRecords(TODAY), entries: [entry("a", "2026-01-01", "雨")] }) }, "normal");
  assert.match(none.calls[1].text, /お金の記録はまだ取り込まれていない/);
  assert.match(r.seen ?? "", /お金の記録はまだ無し/);
  const broken = fake(pick, { answer: "読めなかった" });
  await askSelf(broken.ask, { question: "いくら使った？", book: openAsk({ ...emptyRecords(TODAY), failed: ["お金"] }) }, "normal");
  assert.match(broken.calls[1].text, /読み込めなかった（記録が無いのではない）/);
});

test("軽いモデルが選べなくても、言葉の検索と満遍なく抜いた日記で答える", async () => {
  const r = emptyRecords(TODAY);
  r.entries = Array.from({ length: 200 }, (_, i) => entry(`e${i}`, `20${10 + Math.floor(i / 20)}-01-${String((i % 20) + 1).padStart(2, "0")}`, i === 5 ? "自転車に乗れた日" : "なんでもない一日。".repeat(5)));
  const { ask, calls } = fake("こわれた返事", { answer: "乗れた" });
  await askSelf(ask, { question: "自転車はいつ？", book: openAsk(r) }, "normal");
  assert.match(calls[1].text, /自転車に乗れた日/);
  assert.ok((calls[1].text.match(/なんでもない一日/g) ?? []).length > 50);
  assert.equal(plainPick("固定費はいくら？").money?.fixed, true);
  assert.equal(plainPick("好きな本は？").money, null);
});

test("熟考：上位モデルに、日記の要約の全部と、期間の本文を多めに渡す", async () => {
  const book = openAsk(fullRecords());
  const { ask, calls } = fake({ ...nothing, periods: [{ from: "2026-01-01", to: "2026-12-31" }] }, { answer: "いい年" });
  const r = await askSelf(ask, { question: "今年を全部ふり返って", book }, "deep");
  assert.equal(calls[1].model, "pro");
  assert.match(calls[1].text, /日記の要約（全部の日）\n【2016-04】/);
  assert.equal(r.diaryCount, 3); // 2026年の3件の本文
  const cost = (m: "normal" | "deep"): number => estimateSelfAsk(book, m, USUAL_MODEL);
  assert.ok(cost("deep") > cost("normal"));
});

test("選んだ中身の読み取り：おかしな形は捨てる", () => {
  const book = openAsk(fullRecords());
  const p = parsePick(JSON.stringify({ dates: ["2026-08-13", 3, "x"], ids: ["b1", "b1"], periods: [{ from: "2026-12-31", to: "2026-01-01" }, { from: "2026-01-01", to: "2026-02-30x" }], money: { items: "食費", dir: "変" }, events: [{ from: "2026-08-13", to: "2026-08-15" }], days: "true" }), "q", book);
  assert.deepEqual([p.dates, p.ids, p.periods, p.days], [["2026-08-13"], ["b1"], [], false]);
  assert.deepEqual(p.money, { items: [], names: [], dir: "both", balance: false, fixed: false });
  assert.equal(p.events[0].title, "出来事");
});

test("日記を集める：選ばれた日が先、長すぎるものは枠の中に、お金の記録の日は前の3日も", () => {
  const r = emptyRecords(TODAY);
  r.entries = [entry("a", "2026-08-12", "使った日"), entry("b", "2026-08-15", "記録された日"), entry("c", "2026-01-01", "あ".repeat(9000)), entry("d", "2026-02-01", "関係ない")];
  const pick: AskPick = { ...nothing, money: { items: [], names: [], dir: "out", balance: false, fixed: false } };
  assert.deepEqual(gatherDiary(r, pick, ["2026-08-15"], 24000, false).map((e) => e.id), ["a", "b"]);
  assert.deepEqual(gatherDiary(r, { ...pick, dates: ["2026-01-01"] }, [], 24000, false).map((e) => e.id), ["c"]);
});

test("目次の行：短い行はそのまま、長い行だけ同じ長さに切って枠に入れる", () => {
  const out = fitLines(["あ", "い".repeat(100), "う".repeat(50)], 60);
  assert.equal(out[0], "あ");
  assert.equal(out[1].length, out[2].length);
  assert.ok(out.join("\n").length <= 60);
});

test("normalizeSelfAskRecord: 過去の質問を読み直せる", () => {
  const r = normalizeSelfAskRecord({ id: "q1", q: "好きな本は？", at: "2026-12-20", createdAt: "2026-12-20T10:00:00Z", answer: "本です", dates: ["2026-12-01", 3], mode: "deep", diaryCount: 4, usage: { input: 1000, output: 200, yen: 0.4, cached: 10 }, estimate: 20, seen: "日記4件", sums: ["a", 1], doubt: "" });
  assert.ok(r);
  assert.deepEqual(r.dates, ["2026-12-01"]);
  assert.equal(r.mode, "deep");
  assert.deepEqual(r.usage, { input: 1000, output: 200, yen: 0.4, cached: 10 });
  assert.equal(r.estimate, 20);
  assert.deepEqual([r.seen, r.sums, r.doubt], ["日記4件", ["a"], undefined]);
  assert.equal(normalizeSelfAskRecord({ q: "", answer: "x" }), null);
  const old = normalizeSelfAskRecord({ q: "古い", at: "2026-12-19", answer: "a" });
  assert.ok(old && !old.usage && !old.seen && old.createdAt.startsWith("2026-12-19"));
  assert.deepEqual(sortSelfAsk([r, old]).map((x) => x.q), ["古い", "好きな本は？"]);
});
