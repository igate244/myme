import { test } from "node:test";
import assert from "node:assert/strict";
import { pickEntries, askDiary, sampleDiary, todoCandidates } from "../src/domain/aiDiary.ts";
import type { DiaryEntry, TodoItem } from "../src/domain/models.ts";

const e = (date: string, text: string): DiaryEntry => ({ id: date, date, text, tags: [], source: "myme", createdAt: 1, updatedAt: 1 });
const list = [e("2023-05-01", "公園で自転車の練習"), e("2023-05-03", "ついに自転車に乗れた！"), e("2024-01-01", "初詣")];

test("日記に聞く：言葉で絞って古い順に", () => {
  const p = pickEntries(list, ["自転車", "乗れた"]);
  assert.deepEqual(p.map((x) => x.date), ["2023-05-01", "2023-05-03"]);
  assert.equal(pickEntries(list, ["自転車"], { maxChars: 30 }).length, 1);
  assert.equal(pickEntries(list, ["自転車"], { from: "2023-05-02" }).length, 1);
});

test("日記に聞く：2回聞いて、知らない日付は外す", async () => {
  const calls: string[] = [];
  const ask = async (parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>) => {
    calls.push("text" in parts[0] ? parts[0].text : "");
    return calls.length === 1 ? '{"keywords":["自転車"],"from":null,"to":null}' : '{"answer":"2023年5月3日に乗れたよ","dates":["2023-05-03","2099-01-01"]}';
  };
  const r = await askDiary(ask, "自転車に乗れたのいつ？", list, "2026-12-20");
  assert.equal(r.answer, "2023年5月3日に乗れたよ");
  assert.deepEqual(r.dates, ["2023-05-03"]);
  assert.equal(r.searched, 2);
  assert.ok(!calls[0].includes("初詣")); // 1回目には日記を送らない
});

test("やること候補：済んでないのと重ならない・期限は今日以降だけ", async () => {
  const ask = async () => '{"todos":[{"title":"おむつを買う","due":"2026-12-21"},{"title":"牛乳を買う","due":"2020-01-01"},{"title":"","due":null}]}';
  const existing: TodoItem[] = [{ id: "x", title: "牛乳を買う", createdAt: 1, doneAt: "2026-12-01" }];
  const r = await todoCandidates(ask, e("2026-12-20", "おむつ買わな"), "2026-12-20", existing);
  assert.deepEqual(r, [{ title: "おむつを買う", due: "2026-12-21" }, { title: "牛乳を買う" }]);
});

test("単語帳：指示への足し方", async () => {
  const { wordsHint } = await import("../src/domain/aiDiary.ts");
  assert.equal(wordsHint([]), "");
  assert.ok(wordsHint(["花子（はなこ）", "花ちゃん"]).includes("花子（はなこ）、花ちゃん"));
});

test("単語帳を過去の日記から：2回以上出るものだけ、多い順、読みつき", async () => {
  const { buildWordBook, wordOf } = await import("../src/domain/aiDiary.ts");
  const es = [e("2024-01-01", "花ちゃんと山田公園"), e("2024-01-02", "花ちゃんと山田公園へ"), e("2024-01-03", "花ちゃん、一回だけ海浜館")];
  const ask = async () => '{"words":[{"word":"花ちゃん","reading":"はなちゃん"},{"word":"山田公園","reading":"やまだこうえん"},{"word":"海浜館","reading":"かいひんかん"}]}';
  const r = await buildWordBook(ask, es);
  assert.deepEqual(r, ["花ちゃん（はなちゃん）", "山田公園（やまだこうえん）"]);
  assert.equal(wordOf("花ちゃん（はなちゃん）"), "花ちゃん");
});

test("文体：見本は日にちを散らして、説明書と見本を指示に足す", async () => {
  const { pickStyleSamples, buildStyle, styleHint } = await import("../src/domain/aiDiary.ts");
  const long = "あ".repeat(100);
  const es = Array.from({ length: 30 }, (_, i) => e(`2024-01-${String(i + 1).padStart(2, "0")}`, long + i));
  const picked = pickStyleSamples(es, 5);
  assert.equal(picked.length, 5);
  assert.equal(new Set(picked.map((p) => p.date)).size, 5);
  assert.equal(pickStyleSamples([e("2024-01-01", "短い")], 5).length, 0);
  const s = await buildStyle(async () => "- 語尾は「〜した」\n- 笑をよく使う", es);
  assert.ok(s.guide.includes("語尾"));
  assert.equal(s.samples.length, 5);
  assert.ok(styleHint(s).includes("見本"));
  assert.equal(styleHint(null), "");
});

test("単語帳：意味つき（花子（はなこ）：妹の名前）", async () => {
  const { parseWord, formatWord, wordOf, wordsHint } = await import("../src/domain/aiDiary.ts");
  assert.deepEqual(parseWord("花子（はなこ）：妹の名前"), { word: "花子", reading: "はなこ", meaning: "妹の名前" });
  assert.deepEqual(parseWord("花ちゃん"), { word: "花ちゃん", reading: "", meaning: "" });
  assert.equal(wordOf("花子：妹"), "花子");
  assert.equal(formatWord({ word: "花子", reading: "はなこ", meaning: "妹の\n名前" }), "花子（はなこ）：妹の 名前");
  assert.equal(formatWord({ word: "花子" }), "花子");
  const h = wordsHint(["花子（はなこ）：妹の名前", "太郎"]);
  assert.ok(h.includes("・花子（はなこ）：妹の名前") && h.includes("・太郎") && h.includes("意味"));
  assert.ok(!wordsHint(["花子"]).includes("意味"));
});

test("声：日記とToDoに分ける（JSONでなければ全部日記）", async () => {
  const { parseVoiceSplit, voiceToDiaryAndTodos } = await import("../src/domain/aiDiary.ts");
  const r = parseVoiceSplit('{"diary":"今日は公園に行った。","todos":[{"title":"おむつを買う","due":"2026-12-22","repeat":null},{"title":"ピアノ","repeat":{"kind":"week","days":[5,5,9]}},{"title":""}]}');
  assert.equal(r.diary, "今日は公園に行った。");
  assert.deepEqual(r.todos, [{ title: "おむつを買う", due: "2026-12-22" }, { title: "ピアノ", repeat: { kind: "week", days: [5] } }]);
  assert.deepEqual(parseVoiceSplit("ただの文章"), { diary: "ただの文章", todos: [] });
  let sent = "";
  const out = await voiceToDiaryAndTodos(async (parts, opts) => {
    sent = (parts[0] as { text: string }).text + (opts?.system ?? "");
    return '{"diary":"x","todos":[]}';
  }, "AAAA", "audio/webm", "2026-12-21");
  assert.equal(out.diary, "x");
  assert.ok(sent.includes("2026-12-21（月）") && sent.includes("todos"));
});

test("日記から年表の候補：家族にない人や子どもでない成長ははじく", async () => {
  const { timelineCandidates } = await import("../src/domain/aiDiary.ts");
  const fam = [
    { id: "self", name: "自分", role: "self" },
    { id: "k1", name: "A", role: "child" },
    { id: "p1", name: "B", role: "partner" },
  ];
  const ask = async () =>
    JSON.stringify({
      items: [
        { kind: "growth", date: "2026-12-01", title: "自転車に乗れた", detail: "", people: ["k1", "zz"], childId: "k1", tags: ["skill", "bad"] },
        { kind: "growth", date: "bad", title: "ピアノ発表会", detail: "よかった", people: ["p1"], childId: "p1", tags: ["family"] },
        { kind: "life", title: "" },
      ],
    });
  const out = await timelineCandidates(ask, { id: "d", date: "2026-12-02", text: "いろいろあった日" } as never, fam);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { kind: "growth", date: "2026-12-01", title: "自転車に乗れた", detail: "", people: ["k1"], childId: "k1", tags: ["skill"] });
  assert.equal(out[1].kind, "life");
  assert.equal(out[1].date, "2026-12-02");
  assert.deepEqual(out[1].tags, ["family"]);
});

test("sampleDiary：新しい方から半分、残りは満遍なく、古い順で返す", () => {
  const list = Array.from({ length: 100 }, (_, i) => e(`2020-01-${String((i % 28) + 1).padStart(2, "0")}`.replace("2020", String(2000 + i)), "あ".repeat(100)));
  const out = sampleDiary(list, 2000);
  assert.ok(out.length >= 15 && out.length <= 22);
  assert.equal(out[out.length - 1].date.slice(0, 4), "2099");
  assert.ok(out[0].date.slice(0, 4) < "2050");
  assert.ok(out.every((e, i) => i === 0 || out[i - 1].date <= e.date));
});
