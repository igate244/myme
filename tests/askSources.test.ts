// 記録の種類を増やしたときに、「AIに聞く」への渡し忘れに気づくためのテスト（2026-12-26 本人「このアプリ内のデータ全部」）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ASK_SOURCES } from "../src/domain/askSources.ts";
import { buildDocs } from "../src/domain/askDocs.ts";
import { SETTING_SECTIONS } from "../src/domain/backup.ts";
import { askSelf, openAsk } from "../src/domain/selfAsk.ts";
import { TABLES } from "../src/store/tables.ts";
import { fullRecords } from "./askFixture.ts";

const known = new Map(ASK_SOURCES.map((s) => [s.store, s]));
const src = fileURLToPath(new URL("../src", import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(dir, f.name)] : []));
const help = "→ src/domain/askSources.ts の一覧に、AIへの渡し方を1行足して（渡すなら askRecords・store/askRecords・askDocs か askOverview にも）";

test("保存している種類は、全部、渡し方が決めてある", () => {
  for (const t of TABLES) if (t !== "settings") assert.ok(known.has(t), `表 ${t} の渡し方が書いてない${help}`);
  for (const s of SETTING_SECTIONS) assert.ok(known.has(`settings/${s.setting}`), `設定 ${s.setting} の渡し方が書いてない${help}`);
  for (const f of files(src)) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/"settings\/([A-Za-z_]+)"|\bsetting\("([A-Za-z_]+)"/g)) {
      const name = m[1] ?? m[2];
      if (!TABLES.includes(name as never)) assert.ok(known.has(`settings/${name}`), `設定 ${name}（${path.basename(f)}）の渡し方が書いてない${help}`);
    }
    for (const m of text.matchAll(/"users", uid, "([A-Za-z_]+)"/g)) if (m[1] !== "settings") assert.ok(known.has(m[1]), `${m[1]}（${path.basename(f)}）の渡し方が書いてない${help}`);
  }
  assert.equal(known.size, ASK_SOURCES.length, "同じ種類が2回書いてある");
});

/** 種類 → 毎回渡す要約に出るはずの目印／選ばれたときに出るはずの目印 */
const MARKS: Record<string, { always?: string[]; chosen?: string[] }> = {
  diaryMonths: { always: ["4件、2016-04-02〜2026-12-20", "場所の印市", "タグの印"], chosen: ["日記の印"] },
  diaryIndex: { chosen: ["要約の印"] },
  "settings/dailyInputs": { always: ["インプットの印"] },
  bodyRatings: { always: ["良 2日・並 0日・悪 1日"], chosen: ["体調が「良」の日（2日）"] },
  "settings/dayMarks": { always: ["4が1日・3が1日・2が1日・1が0日", "今日の一日（1〜4） 平均3.0（3日）"], chosen: ["一日2/4、コンディション", "今日の一日が3・4の日（2日）"] },
  "settings/dayRatings": { always: ["今日の一日（1〜4） 平均3.0（3日）"], chosen: ["一日3/5（前の5段階のまま）"] },
  "settings/phoneSkip": { chosen: ["数えないアプリ：数えないアプリの印", "むだに分けたアプリ：むだなアプリの印"] },
  health: { always: ["睡眠 平均6時間50分"], chosen: ["歩数7001", "寝ている間の心拍57"] },
  phone: { always: ["スマホ 平均3時間12分"], chosen: ["スマホ3時間12分（使ったアプリの印1時間5分）", "寝る前1時間のスマホ25分"] },
  room: { always: ["部屋 平均18.2℃"], chosen: ["部屋18.2℃・湿度51%"] },
  lifeLogs: { always: ["年表の印"], chosen: ["年表のくわしい印"] },
  growthLogs: { always: ["子どもの記録の印"], chosen: ["逆上がりができた"] },
  works: { always: ["全部で1点。2026年度 1点"], chosen: ["花子の工作", "作品のひとことの印"] },
  workWords: { chosen: ["家族の名前の印「家族のひとことの印」"] },
  familyMembers: { always: ["花子（子ども、2018-05-10生まれ）"] },
  "settings/annualEvents": { always: ["記念日の印"] },
  "settings/people": { chosen: ["会社の印", "人のメモの印"] },
  "settings/profile": { always: ["1990-01-01", "強みの印", "体のリズムの印"] },
  "settings/selfQA": { always: ["釣りの印", "下書きの印（AIが日記から推測した下書き", "家族の印", "好きなものの印"], chosen: ["前の答えの印", "見直した理由の印"] },
  "settings/likes": { always: ["好きな種類の印：今のいちばん＝いちばんの印", "前に好きだった（今は離れている）：離れた好きの印"], chosen: ["どこが好きの印", "好きになった時期 2026-12-24", "2026-12-25まで好きだった"] },
  strategies: { always: ["真理の印"], chosen: ["真理のくわしい印", "実感の印"] },
  "settings/truthFields": { chosen: ["分野の印"] },
  favorites: { always: ["理由つきの好きの印", "苦手の印"], chosen: ["好きな理由の印", "ポイントの印"] },
  "settings/favoriteGenres": { chosen: ["ジャンルの印"] },
  "settings/favoriteInsights": { chosen: ["気づきの印"] },
  selfAsk: { chosen: ["前の質問の印", "AIの答え（本人の記録ではない）：前の答えのAIの印"] },
  readingLog: { always: ["本の印／作者の印／90点"], chosen: ["感想の印", "引用の印"] },
  "settings/todos": { always: ["ToDoの印【重要】"], chosen: ["済んだToDoの印"] },
  "settings/dayGoals": { chosen: ["平日2:15・土日4:45", "睡眠の長さの目標は7:15"] },
  "settings/sleepGoal": { chosen: ["目標23:45"] },
  "settings/shopMemo": { always: ["買い物メモの印"] },
  bucketList: { always: ["VISIONの印"], chosen: ["VISIONのくわしい印", "段取りの印"] },
  "settings/monthPlan": { always: ["作戦会議の印"], chosen: ["作戦の気づきの印"] },
  legacies: {},
  moneyMonths: { always: ["2026年（12/20まで）：出費 722,800円"], chosen: ["お金の明細の印 62,000円"] },
  "settings/moneyStartYear": { always: ["家計簿として見るのは2025年から"] },
  "settings/moneyMarks": {},
  "settings/moneyEvents": { always: ["できごとの合計の印"] },
  "settings/moneyBalance": { always: ["3,111,222円"], chosen: ["株の印"] },
  "settings/moneyBanks": { always: ["1,234,321円"] },
  moodLogs: { chosen: ["気持ちの記録の印"] },
  "settings/customEmotions": { chosen: ["気持ちの名前の印"] },
  companions: { chosen: ["前の人物名鑑の印"] },
  experiments: { chosen: ["実験の結果の印"] },
  counterItems: { chosen: ["カウンターの印"] },
  counterLogs: { chosen: ["合わせて7"] },
  "settings/selfBook": { chosen: ["昔の説明書の印"] },
  "settings/geminiWords": {},
};

/** 目次の全部を選んだことにして聞く。実際に送る文を返す */
const send = async (question: string, all: boolean): Promise<{ catalog: string; sent: string }> => {
  const calls: string[] = [];
  const book = openAsk(fullRecords());
  await askSelf(
    async (parts) => {
      calls.push((parts[0] as { text: string }).text);
      if (calls.length > 1) return JSON.stringify({ answer: "はい", dates: [] });
      const ids = [...calls[0].matchAll(/([a-z]\d+) /g)].map((m) => m[1]);
      return JSON.stringify(all ? { dates: ["2026-08-13", "2026-08-15"], ids, words: [], periods: [], days: true, money: { items: [], names: [], dir: "both", balance: true, fixed: true }, events: [{ title: "海", from: "2026-08-13", to: "2026-08-15" }] } : { dates: [], ids: [], words: [], periods: [], days: false, money: null, events: [] });
    },
    { question, book },
    "normal",
  );
  return { catalog: calls[0], sent: calls[1] };
};

test("渡すと決めた種類は、本当に文に出てくる（要約は毎回、くわしい中身は選ばれたとき）", async () => {
  const none = await send("こんにちは", false);
  const full = await send("全部見せて", true);
  for (const s of ASK_SOURCES) {
    if (s.how === "never") continue;
    const m = MARKS[s.store];
    assert.ok(m, `${s.store} の目印が無い → tests/askFixture.ts に作りものの記録を、ここに目印を足して`);
    for (const x of m.always ?? []) assert.ok(none.sent.includes(x), `${s.label}：毎回渡す要約に「${x}」が無い`);
    for (const x of m.chosen ?? []) assert.ok(full.sent.includes(x) || full.catalog.includes(x), `${s.label}：選んでも「${x}」が出てこない`);
    for (const x of m.chosen ?? []) if (s.how === "chosen" && s.store !== "settings/people") assert.ok(!none.sent.includes(x), `${s.label}：選んでいないのに「${x}」が出ている`);
  }
});

test("手紙は聞かれたときだけ。写真・口座の番号は、いつも渡さない", async () => {
  const usual = await send("全部見せて", true);
  assert.doesNotMatch(usual.catalog + usual.sent, /手紙の題名の印|手紙の中身の印/);
  assert.match(usual.sent, /1通ある/);
  const asked = await send("未来への手紙に何を書いたっけ？", true);
  assert.match(asked.catalog, /手紙の題名の印/);
  assert.match(asked.sent, /手紙の中身の印/);
  for (const t of [usual, asked]) assert.doesNotMatch(t.catalog + t.sent, /写真の印|1234567/);
});

test("質問に出てこない人の説明は送らない", async () => {
  assert.doesNotMatch((await send("こんにちは", false)).sent, /出てこない人の印/);
  assert.match((await send("佐藤 次郎ってどんな人？", false)).sent, /出てこない人の印/);
});

test("達成した日がわからないものは、目標の日を達成した日として渡さない", () => {
  const r = fullRecords();
  const base = { ...r.buckets[0], status: "done" as const, deadline: "2020-08-01" };
  r.buckets = [base, { ...base, id: "v2", doneDate: "2021-01-02" }];
  const [a, b] = buildDocs(r, false).filter((d) => d.id.startsWith("v"));
  assert.equal(a.date, "");
  assert.ok(a.body.includes("達成した日は分からない") && a.body.includes("目標 2020-08-01"));
  assert.equal(b.date, "2021-01-02");
});
