// 期間を選んで1つのファイルに書き出す（作りものの記録）
import { test } from "node:test";
import assert from "node:assert/strict";
import { ASK_SOURCES } from "../src/domain/askSources.ts";
import { yen } from "../src/domain/money.ts";
import { openMoney } from "../src/domain/moneyAsk.ts";
import { outOf, partsOf } from "../src/domain/moneyInsight.ts";
import { bodyDaysFor, buildExport, DEFAULT_PARTS, EXPORT_RULES, monthsOf, openExport, PARTS, spanName, type PartId } from "../src/domain/exportText.ts";
import { entry, fullRecords } from "./askFixture.ts";

const Y2026 = { from: "2026-01-01", to: "2026-12-31" };
const ALL = PARTS.map((p) => p.id);
const make = (parts: PartId[] = ALL, span = Y2026, r = fullRecords()): string => buildExport(openExport(r), span, parts).text;

test("保存している種類は、全部、書き出すかどうかが決めてある", () => {
  assert.deepEqual(Object.keys(EXPORT_RULES).sort(), ASK_SOURCES.filter((s) => s.how !== "never").map((s) => s.store).sort(), "src/domain/exportText.ts の EXPORT_RULES に1行足して（入れるなら、その部分の文にも）。AIに渡さない種類は書かない");
});

/** 種類 → 書き出した文に出るはずの目印。2026年に入るもの */
const MARKS: Partial<Record<string, string[]>> = {
  diaryMonths: ["日記の印", "場所の印市", "｜写真1｜#タグの印"], "settings/dailyInputs": ["2026-12-20 インプットの印"],
  "settings/dayMarks": ["2026-12-21 月|4|良"], "settings/dayRatings": ["2026-12-19 土|3/5"], bodyRatings: ["2026-12-20 日|2|悪"], "settings/phoneSkip": ["むだ時間"], health: ["|5:00|0:10|"], phone: ["使ったアプリの印 1:05"],
  "settings/dayGoals": ["平日2:15・土日4:45", "目標は7:15"], "settings/sleepGoal": ["目標23:45"], room: ["18.2|51"],
  growthLogs: ["2026-06-01 花子：子どもの記録の印。逆上がりができた"], works: ["2026-10-30 花子の工作：作品のひとことの印"], workWords: ["家族の名前の印「家族のひとことの印」"], familyMembers: ["花子（子ども、2018-05-10生まれ、2026-12-26の時点で8歳）"], "settings/annualEvents": ["記念日の印"], "settings/people": ["会社の印", "人のメモの印"],
  "settings/profile": ["1990-01-01", "強みの印"], "settings/selfQA": ["釣りの印", "下書きの印（AIが日記から推測した下書き", "1.家族の印", "好きなものの印", "前の答えの印", "見直した理由の印"], strategies: ["真理のくわしい印", "実感の印"], "settings/truthFields": ["分野の印"],
  "settings/likes": ["種類の印", "どこが好きの印", "いちばんの印", "2026-12-25まで好きだった"],
  favorites: ["好きな理由の印", "ポイントの印", "[苦手] 苦手の印"], "settings/favoriteGenres": ["ジャンルの印"], "settings/favoriteInsights": ["2026-03-01 気づきの印"], selfAsk: ["2026-12-21 前の質問の印"], "settings/selfBook": ["昔の説明書の印"],
  readingLog: ["2026-03-01読了 本の印", "90点", "感想の印", "引用の印"], "settings/todos": ["ToDoの印", "2026-12-20 済んだToDoの印"], "settings/shopMemo": ["買い物メモの印"], bucketList: ["VISIONのくわしい印", "段取りの印"], "settings/monthPlan": ["作戦会議の印"], legacies: ["手紙の題名の印", "手紙の中身の印"],
  moneyMonths: ["2026-08-14|お金の明細の印|62000|趣味・娯楽/旅行|特別"], "settings/moneyMarks": [], "settings/moneyStartYear": [], "settings/moneyEvents": ["できごとの合計の印"], "settings/moneyBalance": ["3,111,222円", "株の印 2円"], "settings/moneyBanks": ["1,234,321円"],
  moodLogs: ["気持ちの記録の印"], "settings/customEmotions": ["気持ちの名前の印"], counterItems: [], counterLogs: [], companions: [], experiments: [],
};

test("入れると決めた種類は、本当に文に出てくる。外した種類は出てこない", () => {
  const text = make();
  for (const [store, part] of Object.entries(EXPORT_RULES)) {
    if (part === "out" || store === "lifeLogs") continue;
    const marks = MARKS[store];
    assert.ok(marks, `${store} の目印が無い`);
    const without = make(ALL.filter((p) => p !== part));
    for (const m of marks) {
      assert.ok(text.includes(m), `${store}：「${m}」が無い`);
      if (part !== "body" || !/目標|むだ/.test(m)) assert.ok(!without.split("## 言葉と点の意味")[1].includes(m), `${store}：外したのに「${m}」が出ている`);
    }
  }
  assert.doesNotMatch(text, /undefined|NaN|\[object|null/);
});

test("手紙は、はじめは入れない。写真・口座の番号・AIの答えは、いつも入れない", () => {
  const usual = make(DEFAULT_PARTS);
  assert.doesNotMatch(usual, /手紙の題名の印|手紙の中身の印/);
  assert.match(usual, /未来への手紙：1通ある（本人が入れないことにした）/);
  assert.doesNotMatch(make(), /写真の印|1234567|前の答えのAIの印/);
  const r = fullRecords();
  r.pastAsks = [{ id: "a", q: "妻への手紙に何を書いた？", at: "2026-05-01", answer: "" }];
  assert.doesNotMatch(make(DEFAULT_PARTS, Y2026, r), /妻への手紙/);
  assert.match(make(ALL, Y2026, r), /妻への手紙/);
});

test("文の中のパスワード・カード番号・鍵・細かい座標は伏せる", () => {
  const r = fullRecords();
  r.entries = [entry("x", "2026-03-03", "パスワードはabcd1234 カードは4111 1111 1111 1111 鍵AIzaSyA1234567890abcdefghijklmn 場所33.123456, 131.123456 歩いた")];
  assert.doesNotMatch(make(ALL, Y2026, r), /abcd1234|4111 1111|AIzaSy|33\.1234/);
  assert.match(make(ALL, Y2026, r), /歩いた/);
});

test("期間で絞る：はしの日は入り、外の日は入らない。同じ日の2件も落とさない", () => {
  const r = fullRecords();
  r.entries = [entry("a", "2025-12-31", "前の年の大みそか"), entry("b", "2026-01-01", "元日の朝"), entry("b2", "2026-01-01", "元日の夜"), entry("c", "2026-12-31", "大みそか"), entry("d", "2027-01-01", "次の年の元日")];
  r.today = "2027-01-01";
  const text = make(ALL, Y2026, r);
  for (const x of ["元日の朝", "元日の夜", "] 大みそか", "全部で3件"]) assert.ok(text.includes(x), x);
  assert.doesNotMatch(text, /前の年の大みそか|次の年の元日|書き出した日の2027-01-01まで/);
  assert.match(text, /- 日記：2日分（2026-01-01〜2026-12-31）/);
  assert.match(make(ALL, { from: "2026-08-01", to: "2026-08-31" }), /日記の印[^]*山田さん/);
  assert.doesNotMatch(make(ALL, { from: "2026-08-01", to: "2026-08-31" }), /仕事が長引いて|パン屋/);
});

test("日付の無いもの・年度だけのものは、期間のことと混ぜない", () => {
  const r = fullRecords();
  const v = r.buckets[0];
  r.buckets = [{ ...v, id: "1", title: "日付なしで達成", status: "done", deadline: "2026-08-01" }, { ...v, id: "2", title: "2026年に達成", status: "done", doneDate: "2026-05-05" }, { ...v, id: "3", title: "昔の達成", status: "done", doneDate: "2020-05-05" }];
  const g = r.growthLogs[0];
  r.growthLogs = [{ ...g, id: "1", date: "", nendo: 2025, content: "年中のころの言葉" }, { ...g, id: "2", date: "", nendo: 2020, content: "ずっと前の年度" }, { ...g, id: "3", date: "2026-06-01", content: "日付のある記録" }];
  r.works = [...r.works, ...[1, 2, 3].map((n) => ({ ...r.works[0], id: `n${n}`, note: undefined }))];
  r.workWords = [];
  const text = make(ALL, Y2026, r);
  const part = (title: string): string => text.split("\n## ").find((x) => x.startsWith(title)) ?? "";
  assert.match(part("VISION：この期間にできたこと"), /2026年に達成/);
  assert.doesNotMatch(part("VISION：この期間にできたこと"), /日付なしで達成|昔の達成/);
  assert.match(part("VISION：できたけれど、いつかは分からないもの"), /日付なしで達成【できた】：達成した日は分からない／目標 2026-08-01/);
  assert.match(text, /ほかの時期にできたもの：昔の達成（2020-05-05）/);
  assert.match(part("子どもの記録と作品：日付が分からないもの"), /2025年度（2025年4月〜2026年3月のどこか） 花子：年中のころの言葉/);
  assert.doesNotMatch(text, /ずっと前の年度/);
  assert.match(part("子どもの作品：ひとことの無いもの"), /2026-10：花子の工作3点/);
});

test("お金：数字は「資産」の画面と同じ。出費と収入は並べるだけ", () => {
  const r = fullRecords();
  r.money = [...r.money, { ...r.money[0], id: "in", date: "2026-07-25", name: "給与の印", amount: 300000, cat: "収入", sub: "給与" }, { ...r.money[0], id: "skip", date: "2026-07-26", name: "振替の印", amount: -999, skip: true }, { ...r.money[0], id: "old", date: "2025-07-25", name: "去年の明細", amount: -500 }];
  const text = make(ALL, Y2026, r);
  const v = openMoney(r);
  const p = partsOf(v.books.filter((x) => x.date.startsWith("2026")), v.part);
  assert.ok(text.includes(`- 出費 ${yen(outOf(p))}円`) && text.includes("- 収入 300,000円"));
  assert.match(text, /2026-07-25\|給与の印\|300000\|収入\/給与/);
  assert.doesNotMatch(text, /振替の印|去年の明細/);
  assert.doesNotMatch(text.replace(/差し引き・黒字・赤字は出さない/, ""), /差し引き|黒字|赤字|net/);
  assert.match(text, /出費の項目\|この期間の合計\|2026-01\|/);
  assert.match(text, /住宅\|660000\|60000\|/);
});

test("まわりの人は、このファイルに名前が出てくる人だけ。日記を外せば、日記だけに出る人も出ない", () => {
  assert.doesNotMatch(make(), /出てこない人の印|鈴木 三郎/);
  assert.match(make(), /山田 太郎/);
  assert.doesNotMatch(make(["kids"]), /山田 太郎/);
});

test("読めなかった種類・記録の無い種類・外した種類を、ファイルの頭に書く", () => {
  const r = fullRecords();
  r.failed = ["スマホの使用時間"];
  r.books = [];
  r.inputs = {};
  const text = make(DEFAULT_PARTS.filter((p) => p !== "money"), Y2026, r);
  assert.match(text, /読み込めなかった種類（[^）]*）：スマホの使用時間/);
  assert.match(text, /この期間に記録が無かった種類：読書とインプット/);
  assert.match(text, /本人が今回は外した種類：お金/);
  assert.doesNotMatch(text, /722,800|出費\(円\)|家計簿アプリ/);
});

test("記録が1つも無くても、期間が逆でも落ちない", () => {
  const r = fullRecords();
  for (const span of [{ from: "2010-01-01", to: "2010-01-31" }, { from: "2026-12-31", to: "2026-01-01" }]) assert.match(make(ALL, span, r), /# MYMEの記録/);
});

test("名前と日数", () => {
  assert.equal(spanName(Y2026), "2026年");
  assert.equal(spanName({ from: "2026-02-01", to: "2026-02-28" }), "2026年2月");
  assert.equal(spanName({ from: "2027-01-01", to: "2027-01-01" }), "2027-01-01");
  assert.equal(spanName({ from: "2026-08-13", to: "2026-08-20" }), "2026-08-13〜2026-08-20");
  assert.equal(monthsOf({ from: "2025-11-03", to: "2026-02-01" }).join(), "2025-11,2025-12,2026-01,2026-02");
  assert.ok(bodyDaysFor(Y2026, "2027-01-01") >= 365 + 28);
});
