// 続けて聞く（前のやりとりの渡し方）のテスト。記録は作りもの（askFixture.ts）
import { test } from "node:test";
import assert from "node:assert/strict";
import { USUAL_MODEL } from "../src/domain/aiPrice.ts";
import type { Ask } from "../src/domain/aiDiary.ts";
import { talkText, type Turn } from "../src/domain/askTalk.ts";
import { askSelf, estimateSelfAsk, normalizeSelfAskRecord, openAsk, talksOf, type SelfAnswer, type SelfAskRecord } from "../src/domain/selfAsk.ts";
import { fullRecords, TODAY } from "./askFixture.ts";

const nothing = { dates: [], ids: [], words: [], periods: [], days: false, money: null, events: [] };
interface Sent {
  pick: string;
  answer: string;
  system: string;
}
const step = async (question: string, turns: Turn[], pick: unknown, answer: unknown, records = fullRecords()): Promise<{ turn: Turn & SelfAnswer; sent: Sent }> => {
  const sent: Sent = { pick: "", answer: "", system: "" };
  const ask: Ask = async (parts, o) => {
    const text = (parts[0] as { text: string }).text;
    if (o?.model === "lite") {
      sent.pick = text;
      if (pick instanceof Error) throw pick;
      return JSON.stringify(pick);
    }
    sent.answer = text;
    sent.system = o?.system ?? "";
    return JSON.stringify(answer);
  };
  return { turn: { q: question, ...(await askSelf(ask, { question, book: openAsk(records), turns }, "normal")) }, sent };
};
const trip = { ...nothing, dates: ["2026-08-13"], ids: ["b1"], money: { items: [], names: [], dir: "out" }, events: [{ title: "海", from: "2026-08-13", to: "2026-08-15" }] };

test("続きの質問：選ぶほうにも答えるほうにも前のやりとりが渡り、前に読んだ記録も使い回す", async () => {
  const one = await step("夏の旅行でいくら使った？", [], trip, { answer: "[[合計1]]だったよ", dates: ["2026-08-13"], sums: [{ label: "海", ids: ["m1"] }] });
  assert.doesNotMatch(one.sent.pick, /会話の途中|"keep"/);
  assert.equal(one.turn.about, undefined);
  assert.deepEqual(one.turn.used?.dates, ["2026-08-13"]);
  const two = await step("それはどこで？", [one.turn], { ...nothing, keep: true, full: "2026年8月の海の旅行はどこへ行った？" }, { answer: "場所の印市だよ。62,000円の旅行だね" });
  assert.match(two.sent.pick, /ここまでのやりとり（下が新しい）：\n本人：夏の旅行でいくら使った？\nAI：62,000円だったよ/);
  assert.match(two.sent.pick, /前の質問で読んだ記録：日記 2026-08-13／b1／出来事 海/);
  assert.match(two.sent.pick, /質問：それはどこで？$/);
  assert.match(two.sent.answer, /家族で海へ出発/); // 今回は何も選んでいないけど、前の日記・本・お金がもう一度渡る
  assert.match(two.sent.answer, /感想の印/);
  assert.match(two.sent.answer, /出来事「海」/);
  assert.match(two.sent.answer, /質問：それはどこで？\n（話の流れから言い直すと、たぶん：2026年8月の海の旅行はどこへ行った？）$/);
  assert.match(two.sent.system, /今は会話の途中/);
  assert.equal(two.turn.about, "2026年8月の海の旅行はどこへ行った？");
  assert.equal(two.turn.doubt, undefined); // 前の答えの金額をくり返しても、断りは付かない
});

test("目次の書き出しは、続きの質問でも最初の質問と同じ（自動の割引が当たりやすい形）", async () => {
  const one = await step("夏の旅行は？", [], trip, { answer: "海" });
  const two = await step("前の年は？", [one.turn], nothing, { answer: "無い" });
  const head = one.sent.pick.split("――目次はここまで――")[0];
  assert.ok(head.length > 200 && two.sent.pick.startsWith(head));
});

test("「前の年は？」は期間だけ入れかわり、お金の条件は前のまま。関係ない話なら前の記録は渡さない", async () => {
  const first = { ...nothing, periods: [{ from: "2026-01-01", to: "2026-12-31" }], money: { items: ["住宅"], names: [], dir: "out" } };
  const one = await step("今年の家賃は？", [], first, { answer: "660,000円" });
  const two = await step("前の年は？", [one.turn], { ...nothing, periods: [{ from: "2025-01-01", to: "2025-12-31" }], keep: true }, { answer: "無い" });
  assert.deepEqual([two.turn.used?.periods, two.turn.used?.money?.items], [[{ from: "2025-01-01", to: "2025-12-31" }], ["住宅"]]);
  assert.match(two.sent.answer, /◆ 2025年/);
  const other = await step("好きな本は？", [one.turn], { ...nothing, ids: ["b1"], keep: false }, { answer: "本" });
  assert.equal(other.turn.used?.money, undefined);
  assert.doesNotMatch(other.sent.answer, /お金の記録から、質問に合わせて/);
});

test("軽いモデルが選べなくても、前に読んだ記録で続けられる", async () => {
  const one = await step("夏の旅行でいくら使った？", [], trip, { answer: "たくさん" });
  const two = await step("それで？", [one.turn], new Error("x"), { answer: "海" });
  assert.match(two.sent.answer, /家族で海へ出発/);
});

test("手紙：話が続いている間は渡し、別の話題になったら前のやりとりごと渡さない", async () => {
  const one = await step("未来への手紙に何を書いたっけ？", [], { ...nothing, ids: ["y1"] }, { answer: "ひみつの答えの印" });
  assert.equal(one.turn.letters, true);
  const on = await step("それはいつ書いた？", [one.turn], { ...nothing, keep: true, letter: true }, { answer: "1月" });
  assert.match(on.sent.answer, /手紙の中身の印/);
  assert.match(on.sent.answer, /ひみつの答えの印/);
  assert.equal(on.turn.letters, true);
  // 選ぶほうには、続きかどうかを聞くだけで、中身は見せない
  assert.doesNotMatch(on.sent.pick, /ひみつの答えの印|手紙の題名の印|手紙の中身の印/);
  assert.match(on.sent.pick, /"letter":false/);
  for (const pick of [{ ...nothing, keep: true, letter: false }, { ...nothing, keep: false, letter: true }, new Error("x")]) {
    const off = await step("今年は何冊読んだ？", [one.turn, on.turn], pick, { answer: "1冊" });
    assert.doesNotMatch(off.sent.pick + off.sent.answer, /ひみつの答えの印|手紙の題名の印|手紙の中身の印|何を書いたっけ/);
    assert.equal(off.turn.letters, undefined);
  }
});

test("手紙：前に聞いた控えに残った中身も、手紙のことを聞かれたときだけ", async () => {
  const r = fullRecords();
  r.pastAsks = [{ id: "a", q: "あれには何て？", at: TODAY, answer: "控えに残った中身の印", letters: true }, { id: "b", q: "昔の手紙は？", at: TODAY, answer: "前の形の控えの印" }, ...r.pastAsks];
  const usual = await step("控えに残った話は？", [], { ...nothing, ids: ["q1"], words: ["控え", "中身"] }, { answer: "x" }, r);
  assert.doesNotMatch(usual.sent.pick + usual.sent.answer, /控えに残った中身の印|あれには何て|前の形の控えの印/);
  assert.match(usual.sent.answer, /前の質問の印/); // 番号は手紙の控えを抜いて数える
  const asked = await step("手紙の話、前に聞いたよね", [], { ...nothing, words: ["控え"] }, { answer: "x" }, r);
  assert.match(asked.sent.answer, /控えに残った中身の印/);
});

test("聞き返し：答えが空のときだけ。続けて2回は聞き返させない", async () => {
  const one = await step("旅行は？", [], nothing, { answer: "", ask: "費用と行き先、どっちの話？", choices: ["費用", "行き先", 3, "a", "b"] });
  assert.deepEqual([one.turn.answer, one.turn.asking, one.turn.choices], ["費用と行き先、どっちの話？", true, ["費用", "行き先", "a"]]);
  assert.match(one.sent.system, /ふだんは聞き返さずに答える/);
  const two = await step("費用", [one.turn], nothing, { answer: "6万くらい", ask: "ほんとに？" });
  assert.match(two.sent.pick, /AIの聞き返し：費用と行き先/);
  assert.match(two.sent.system, /今回は聞き返さずに答える/);
  assert.deepEqual([two.turn.answer, two.turn.asking], ["6万くらい", undefined]);
});

test("長く続けても、渡す量も目安も頭打ちになる", () => {
  const turns: Turn[] = Array.from({ length: 30 }, (_, i) => ({ q: `質問${i}。${"あ".repeat(500)}`, answer: `答え${i}。${"い".repeat(5000)}` }));
  const text = talkText(turns, { letters: true });
  assert.ok(text.length < 4500, String(text.length));
  assert.match(text, /質問29/);
  assert.doesNotMatch(text, /質問25。/);
  const book = openAsk(fullRecords());
  const cost = (n: number): number => estimateSelfAsk(book, "normal", USUAL_MODEL, turns.slice(0, n));
  assert.ok(cost(1) >= cost(0));
  assert.equal(cost(30), cost(10));
});

test("控え：同じ会話はまとまり、前の形の控えは1問の会話になる。おかしな中身は捨てる", () => {
  const rec = (id: string, createdAt: string, x: Partial<SelfAskRecord> = {}): SelfAskRecord => normalizeSelfAskRecord({ id, q: id, at: "2026-12-26", createdAt, answer: "a", ...x }) as SelfAskRecord;
  const talks = talksOf([rec("c", "2026-12-26T03", { talk: "a" }), rec("b", "2026-12-26T02"), rec("a", "2026-12-26T01")]);
  assert.deepEqual(talks.map((t) => [t.id, t.turns.map((x) => x.id)]), [["b", ["b"]], ["a", ["a", "c"]]]); // 最後に話したほうが下
  const r = normalizeSelfAskRecord({ q: "q", answer: "a", at: "2026-12-26", talk: "t", about: "言い直し", letters: true, asking: true, choices: ["x", 1], used: { dates: ["2026-01-01", "だめ"], docs: ["本||x", 2], periods: [{ from: "2026-02-01", to: "2026-01-01" }], events: "x", money: { items: "x", dir: "out" } } });
  assert.deepEqual([r?.talk, r?.about, r?.letters, r?.asking, r?.choices], ["t", "言い直し", true, true, ["x"]]);
  assert.deepEqual(r?.used, { dates: ["2026-01-01"], docs: ["本||x"], periods: [], events: [], money: { items: [], names: [], dir: "out", balance: false, fixed: false } });
});
