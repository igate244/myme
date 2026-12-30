// 記録の土台（src/store）：記録が消えない・古い中身で上書きしない・写して戻しても同じ、を確かめる
import { test } from "node:test";
import assert from "node:assert/strict";
import { CloudBackend } from "../src/store/cloudBackend.ts";
import { RecordStore } from "../src/store/recordStore.ts";
import { bucketListQ, dailyInputsQ, diaryQ, favoritesQ, lifeLogsQ, moneyQ, selfQAQ, todosQ, worksQ } from "../src/store/queries.ts";
import type { DiaryEntry, TodoItem } from "../src/domain/models.ts";
import { FakeFirestore } from "./fakeFirestore.ts";

const make = (seed: Record<string, Record<string, unknown>> = {}) => {
  const fake = new FakeFirestore();
  for (const [p, d] of Object.entries(seed)) fake.server.set(`users/me/${p}`, d);
  const synced = new Set<string>();
  const open = (): RecordStore => {
    const s = new RecordStore(new CloudBackend({ uid: async () => "me", firestore: async () => ({ db: {}, mod: fake.mod }), syncedBefore: (t) => synced.has(t), markSynced: (t) => void synced.add(t) }));
    s.start("me");
    return s;
  };
  return { fake, open, synced, store: open(), at: (p: string) => fake.server.get(`users/me/${p}`) as Record<string, never> | undefined };
};
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const todo = (id: string, title = id): TodoItem => ({ id, title, createdAt: 1 });
const entry = (id: string, date: string, text: string, photos?: string[]): DiaryEntry => ({ id, date, text, tags: [], source: "myme", createdAt: 1, updatedAt: 1, ...(photos ? { photos } : {}) });
const titles = (v: unknown): string[] => (v as { value: TodoItem[] }).value.map((t) => t.title);

test("ToDo：一覧を読み終わる前に足しても、前からあるものは消えない", async () => {
  const { fake, store, at } = make({ "settings/todos": { value: [todo("a"), todo("b")] } });
  fake.latency = 20;
  await store.changeTodos((l) => [...l, todo("c")]);
  assert.deepEqual(titles(at("settings/todos")), ["a", "b", "c"]);
});

test("ToDo：電波が無くて今の中身が分からないときは、書かずにエラーにする", async () => {
  const { fake, store, at } = make({ "settings/todos": { value: [todo("a")] } });
  fake.setOnline(false);
  await assert.rejects(store.changeTodos((l) => [...l, todo("b")]));
  fake.setOnline(true);
  await wait(5);
  assert.deepEqual(titles(at("settings/todos")), ["a"]);
});

test("ToDo：続けて何回足しても全部残り、画面にはその場で出る", async () => {
  const { fake, store, at } = make({ "settings/todos": { value: [todo("a")] } });
  await store.get(todosQ);
  fake.latency = 15;
  const all = Promise.all(["b", "c", "d"].map((x) => store.changeTodos((l) => [...l, todo(x)])));
  assert.deepEqual(store.peek(todosQ)?.map((t) => t.id), ["a", "b", "c", "d"]);
  await all;
  assert.deepEqual(titles(at("settings/todos")), ["a", "b", "c", "d"]);
  assert.deepEqual(store.peek(todosQ)?.map((t) => t.id), ["a", "b", "c", "d"]);
});

test("ほかの端末で足したものは、手元が古いままでも消さない", async () => {
  const { fake, store, at } = make({ "settings/todos": { value: [todo("a")] } });
  await store.get(todosQ);
  // 裏にいる間（見張りが届かない間）に、ほかの端末が足した
  fake.server.set("users/me/settings/todos", { value: [todo("a"), todo("pc")] } as never);
  (store.backend as CloudBackend).distrust();
  await store.changeTodos((l) => [...l, todo("b")]);
  assert.deepEqual(titles(at("settings/todos")), ["a", "pc", "b"]);
});

test("ほかの端末の変更は、開いている画面にも出る", async () => {
  const { fake, store } = make({ "settings/todos": { value: [todo("a")] } });
  let told = 0;
  store.subscribe(todosQ, () => (told += 1));
  await store.get(todosQ);
  fake.remote("users/me/settings/todos", { value: [todo("a"), todo("pc")] });
  await wait(5);
  assert.deepEqual(store.peek(todosQ)?.map((t) => t.id), ["a", "pc"]);
  assert.ok(told >= 2);
});

test("書き込みが断られたら画面も元に戻り、エラーになる", async () => {
  const { fake, store } = make({ "settings/todos": { value: [todo("a")] } });
  await store.get(todosQ);
  fake.reject = () => true;
  await assert.rejects(store.changeTodos((l) => [...l, todo("x")]));
  await wait(5);
  assert.deepEqual(store.peek(todosQ)?.map((t) => t.id), ["a"]);
});

test("日記：写真を上げている間に本文を直しても、直した本文が残る", async () => {
  const { fake, store } = make({ "diaryMonths/2026-01": { entries: [entry("d", "2026-01-05", "はじめ", ["pending:1"])] } });
  await store.get(diaryQ);
  fake.latency = 10;
  const edit = store.saveDiaryEntry(entry("d", "2026-01-05", "直した", ["pending:1"]));
  const swap = store.editDiaryEntry("d", (e) => ({ ...e, photos: e.photos?.map((p) => (p === "pending:1" ? "big|small" : p)) }));
  await Promise.all([edit, swap]);
  const e = (await store.get(diaryQ))[0];
  assert.equal(e.text, "直した");
  assert.deepEqual(e.photos, ["big|small"]);
});

test("日記：同じ月に続けて書いても、どちらも残る", async () => {
  const { fake, store, at } = make({ "diaryMonths/2026-01": { entries: [entry("a", "2026-01-01", "元日")] } });
  fake.latency = 5;
  await Promise.all([store.saveDiaryEntry(entry("b", "2026-01-02", "2日")), store.saveDiaryEntry(entry("c", "2026-01-03", "3日"))]);
  assert.equal((at("diaryMonths/2026-01") as unknown as { entries: unknown[] }).entries.length, 3);
});

test("日記：別の月へ動かすときは、新しい月に入れてから前の月を消す", async () => {
  const { fake, store, at } = make({ "diaryMonths/2026-01": { entries: [entry("d", "2026-01-31", "本文")] } });
  await store.saveDiaryEntry(entry("d", "2026-02-01", "本文"), "2026-01-31");
  assert.deepEqual(fake.writes, ["users/me/diaryMonths/2026-02", "users/me/diaryMonths/2026-01"]);
  assert.equal(at("diaryMonths/2026-01"), undefined);
  assert.deepEqual((await store.get(diaryQ)).map((e) => e.date), ["2026-02-01"]);
});

test("CORE：読み終わる前に答えても、前の答えは消えない", async () => {
  const { store, at } = make({ "settings/selfQA": { value: { answers: { l1: { mine: "釣り" } }, values: ["家族"], collection: [] } } });
  await store.changeSelfQA((qa) => ({ ...qa, answers: { ...qa.answers, l2: { mine: "車" } } }));
  const v = (at("settings/selfQA") as unknown as { value: { answers: Record<string, { mine: string }>; values: string[] } }).value;
  assert.equal(v.answers.l1.mine, "釣り");
  assert.equal(v.answers.l2.mine, "車");
  assert.deepEqual(v.values, ["家族"]);
});

test("2回目からは端末の控えですぐ出て、あとからサーバーの中身になる", async () => {
  const { fake, open, synced } = make({ "settings/todos": { value: [todo("a"), todo("new")] } });
  synced.add("settings");
  fake.cache.set("users/me/settings/todos", { value: [todo("a")] } as never);
  fake.latency = 40;
  const s = open();
  assert.deepEqual((await s.get(todosQ)).map((t) => t.id), ["a"]);
  await wait(60);
  assert.deepEqual(s.peek(todosQ)?.map((t) => t.id), ["a", "new"]);
});

test("端末の控えが一部だけかもしれないときは、サーバーの返事を待ってから出す", async () => {
  const { fake, open } = make({ "settings/todos": { value: [todo("a")] }, "settings/profile": { value: { name: "たろう" } } });
  fake.cache.set("users/me/settings/profile", { value: { name: "たろう" } } as never);
  fake.latency = 20;
  assert.deepEqual((await open().get(todosQ)).map((t) => t.id), ["a"]);
});

test("追加・編集・削除・インプット・要約", async () => {
  const { store, at } = make();
  const added = await store.addFavorite({ genreId: "anime", feeling: "dislike", title: "X", level: 1, points: [] });
  await store.updateFavorite(added.id, { ...added, title: "Y" });
  assert.equal((await store.get(favoritesQ))[0].title, "Y");
  await store.deleteFavorite(added.id);
  assert.equal((await store.get(favoritesQ)).length, 0);
  await assert.rejects(store.updateFavorite("none", { ...added }));

  await store.saveDailyInput("2026-01-01", "『本』");
  await store.saveDailyInput("2026-01-02", "曲");
  await store.saveDailyInput("2026-01-01", null);
  assert.deepEqual(await store.get(dailyInputsQ), { "2026-01-02": "曲" });

  await store.saveDiaryIndex({ d1: { d: "2026-01-05", s: "要約" } as never, d2: { d: "2026-01-06", s: "要約2" } as never });
  await store.removeDiaryIndex("d1", "2026-01-05");
  assert.deepEqual(Object.keys((at("diaryIndex/2026-01") as unknown as { items: object }).items), ["d2"]);
});

const sample = {
  profile: { id: "x", name: "たろう" },
  lifeLog: [{ id: "a", date: "2020-01-01", title: "転職", tags: [], createdAt: 1 }, { id: "b", date: "2021-01-01", title: "引っ越し", tags: ["family"], createdAt: 2 }],
  bucketList: [{ id: "q", title: "旅", status: "want", checklist: [{ id: "c", label: "予約", isDone: true }] }],
  strategies: [{ id: "s", title: "早寝は正義", kind: "lesson", createdAt: "2026-01-01T00:00:00Z" }],
  counterItems: [{ id: "k", title: "筋トレ" }],
  counterLogs: [{ id: 1, itemId: "k", date: "2026-01-01" }, { id: 2, itemId: "k", date: "2026-01-02" }],
  growthLogs: [{ id: "g", childId: "c1", date: "2026-01-01", content: "歩いた" }],
  familyMembers: [{ id: "c1", name: "長女" }],
  favorites: [{ id: "f", title: "漫画", genreId: "manga", feeling: "like", level: 3, points: ["仲間"] }],
  truthFields: [{ id: "work", label: "仕事", color: "#fff" }],
  todos: [todo("t")],
  diary: [entry("d1", "2025-12-31", "大晦日"), entry("d2", "2026-01-01", "元日")],
  people: { people: [{ id: "p", name: "山田花子", category: "friend" }], relations: [] },
  dailyInputs: { "2026-01-01": "曲" },
  dayRatings: { "2026-01-01": 4 },
  dayMarks: { "2026-01-01": 0, "2026-01-02": 4 },
  phoneSkip: { apps: ["地図"], waste: ["動画"] },
  selfQA: { answers: { l1: { mine: "釣り" } }, values: ["家族"], collection: [] },
  readingLog: [{ id: "r", title: "本", kind: "book", authors: [], finishes: [{ date: "2026-01-01" }], tags: [], quotes: [] }],
  selfAsk: [{ id: "q1", q: "強みは？", at: "2026-01-01", createdAt: "2026-01-01T00:00:00Z", answer: "粘り強い" }],
  geminiWords: ["段取り（だんどり）"],
  bodyRatings: { "2026-01-01": { rating: 3, scale: 3, updatedAt: 1 } },
  money: [{ id: "m1", date: "2026-01-02", name: "店A", amount: -500, bank: "カードA", cat: "食費" }, { id: "m2", date: "2012-05-01", name: "入金", amount: 1000, bank: "銀行A", cat: "未分類", skip: true }],
  moneyStartYear: 2025,
  moneyBalance: { items: ["預金"], years: { "2026": "0131:100:100" } },
  moneyBanks: { "あ銀行": [{ date: "2026-01-31", balance: 100 }] },
  moneyMarks: { rows: { m1: "special" }, names: { "店b": "fixed" } },
  moneyEvents: [{ id: "e1", title: "旅行", from: "2026-01-02", to: "2026-01-03", ids: ["m1"] }],
  moneyOnTimeline: [2026],
};

test("バックアップを戻して書き出すと、同じ中身になる（CORE・人・インプット・読書記録・AIに聞いたこと・調子も）", async () => {
  const { store } = make();
  await store.importData(sample);
  const out = await store.exportAllData();
  assert.equal((out.lifeLog as unknown[]).length, 2);
  assert.equal((out.diary as unknown[]).length, 2);
  assert.equal((out.selfQA as { answers: Record<string, { mine: string }> }).answers.l1.mine, "釣り");
  assert.equal((out.people as { people: unknown[] }).people.length, 1);
  assert.deepEqual(out.dailyInputs, { "2026-01-01": "曲" });
  assert.deepEqual([out.dayRatings, out.dayMarks, out.phoneSkip], [sample.dayRatings, sample.dayMarks, sample.phoneSkip]);
  assert.equal((out.readingLog as unknown[]).length, 1);
  assert.deepEqual(out.geminiWords, ["段取り（だんどり）"]);
  assert.deepEqual(out.bodyRatings, sample.bodyRatings);
  assert.deepEqual(out.money, sample.money);
  assert.equal(out.moneyStartYear, 2025);
  assert.deepEqual([out.moneyBalance, out.moneyBanks], [sample.moneyBalance, sample.moneyBanks]);
  assert.deepEqual([out.moneyMarks, out.moneyEvents, out.moneyOnTimeline], [sample.moneyMarks, sample.moneyEvents, sample.moneyOnTimeline]);
  assert.equal((await store.get(bucketListQ))[0].checklist[0].isDone, true);
  // もう一度戻しても増えない・変わらない
  await store.importData(JSON.parse(JSON.stringify(out)));
  const again = await store.exportAllData();
  assert.deepEqual(again, out);
});

test("戻すときは先に全部書いて、バックアップに無いものを最後に消す。APIキーなどは残す", async () => {
  const { fake, store, at } = make({
    "lifeLogs/old": { id: "old", userId: "me", date: "2019-01-01", title: "古い" },
    "settings/geminiKey": { value: "secret" },
    "settings/serverBackup": { value: { backupFileId: "x" } },
  });
  await store.importData({ lifeLog: sample.lifeLog });
  assert.equal(fake.writes[fake.writes.length - 1], "users/me/lifeLogs/old");
  assert.deepEqual((await store.get(lifeLogsQ)).map((l) => l.id), ["b", "a"]);
  assert.equal((at("settings/geminiKey") as unknown as { value: string }).value, "secret");
  assert.ok(at("settings/serverBackup"));
});

test("途中で保存に失敗しても、前の記録は消えていない", async () => {
  const { fake, store } = make({ "lifeLogs/old": { id: "old", userId: "me", date: "2019-01-01", title: "古い" } });
  fake.reject = (p) => p.includes("lifeLogs");
  await assert.rejects(store.importData({ lifeLog: sample.lifeLog }));
  assert.ok(fake.server.has("users/me/lifeLogs/old"));
});

test("毎朝4時のサーバーのバックアップからも戻せる（APIキー・サーバーの設定は入れない）", async () => {
  const from = make();
  await from.store.importData(sample);
  await from.store.saveGeminiKey("secret");
  const data: Record<string, Record<string, unknown>> = {};
  for (const [p, d] of from.fake.server) {
    const [, , t, id] = p.split("/");
    (data[t] ??= {})[id] = d;
  }
  const to = make();
  await to.store.importData({ app: "MYME", kind: "serverBackup", date: "2026-01-01", data });
  assert.deepEqual(await to.store.exportAllData(), await from.store.exportAllData());
  assert.equal(to.at("settings/geminiKey"), undefined);
});

test("古いバックアップに入っていないものは、今の記録を残す", async () => {
  const { store } = make({ "settings/selfQA": { value: { answers: { l1: { mine: "釣り" } }, values: [], collection: [] } }, "settings/todos": { value: [todo("a")] } });
  await store.importData({ lifeLog: sample.lifeLog });
  assert.equal((await store.get(selfQAQ)).answers.l1.mine, "釣り");
  assert.equal((await store.get(todosQ)).length, 1);
});

test("家計の取り込み：出し直した年だけ書きかわり、変わらない月は書かない。失敗したら前のまま", async () => {
  const row = (id: string, date: string, amount: number) => ({ id, date, name: "店A", amount, bank: "カードA", cat: "食費" });
  const { fake, store, at } = make({
    "moneyMonths/2025-03": { rows: [row("o", "2025-03-01", -1)] },
    "moneyMonths/2026-01": { rows: [row("a", "2026-01-05", -100)] },
    "moneyMonths/2026-02": { rows: [row("b", "2026-02-05", -200)] },
  });
  const next = { name: "x.csv", modified: 1, rows: [row("a", "2026-01-05", -100), row("c", "2026-06-05", -300)] };
  fake.reject = (p) => p.includes("moneyMonths");
  await assert.rejects(store.importMoney([next]));
  assert.ok(at("moneyMonths/2026-02"));
  fake.reject = () => false;
  fake.writes.length = 0;
  const plan = await store.importMoney([next]);
  assert.deepEqual(plan.years, [{ year: 2026, total: 2, again: true, added: 1, changed: 0, removed: 1 }]);
  assert.deepEqual([...fake.writes].sort(), ["users/me/moneyMonths/2026-02", "users/me/moneyMonths/2026-06"]);
  assert.equal(at("moneyMonths/2026-02"), undefined);
  assert.deepEqual((await store.get(moneyQ)).map((r) => r.id).sort(), ["a", "c", "o"]);
  fake.writes.length = 0;
  await store.importMoney([next]);
  assert.equal(fake.writes.length, 0);
});

test("作品：足す・直す・消すで、前からある子どもの記録は変わらない。直している間に上がった写真も消えない", async () => {
  const old = { id: "g1", childId: "c", date: "2020-01-01", content: "はじめて歩いた", tags: ["skill"], createdAt: 5, むかしの項目: 1 };
  const { store, at, fake } = make({ "growthLogs/g1": old });
  fake.latency = 5;
  const w = { id: "w1", childId: "c", date: "2026-01-01", kind: "art" as const, photos: [{ ref: "pending:1", w: 4, h: 3 }], createdAt: 1 };
  await store.addWorks([w, { ...w, id: "w2" }]);
  await Promise.all([
    store.editWork("w1", (x) => ({ ...x, photos: x.photos.map((p) => (p.ref === "pending:1" ? { ...p, ref: "big|small" } : p)) })),
    store.editWork("w1", (x) => ({ ...x, note: "おうち" })),
  ]);
  const [a] = await store.get(worksQ);
  assert.equal(a.note, "おうち");
  assert.deepEqual(a.photos, [{ ref: "big|small", w: 4, h: 3 }]);
  await store.deleteWork("w2");
  await store.editWork("w2", (x) => ({ ...x, note: "消したものは戻らない" }));
  assert.equal(at("works/w2"), undefined);
  assert.deepEqual(at("growthLogs/g1"), old);
});

test("作品も、書き出して戻すと同じに戻る（毎朝4時の控えからも）", async () => {
  const works = { w1: { id: "w1", childId: "c", nendo: 2024, kind: "writing", photos: [{ ref: "a|b", w: 3, h: 4 }], note: "作文", createdAt: 1 } };
  const { store, at } = make({ "works/w1": works.w1, "lifeLogs/l": { id: "l", title: "x", date: "2020-01-01" } });
  const file = JSON.parse(JSON.stringify(await store.exportAllData()));
  await store.deleteWork("w1");
  await store.importData(file);
  assert.deepEqual(at("works/w1"), works.w1);
  await store.deleteWork("w1");
  await store.importData({ kind: "serverBackup", data: { works, lifeLogs: { l: { id: "l", title: "x", date: "2020-01-01" } } } });
  assert.deepEqual(at("works/w1"), works.w1);
  // 作品が入っていない前のバックアップを戻しても、今の作品は消えない
  const { works: _none, ...before } = file;
  await store.importData(before);
  assert.deepEqual(at("works/w1"), works.w1);
});

test("達成した日がわからないままでも残り、控えから戻しても今日や目標の日にならない", async () => {
  const { store, at } = make({ "bucketList/q": { id: "q", userId: "me", title: "旅", status: "done", category: "other", deadline: "2020-08-01", doneDate: "2026-12-30", checklist: [], createdAt: 1 } });
  const [b] = await store.get(bucketListQ);
  await store.updateBucketItem("q", { ...b, doneDate: undefined });
  assert.ok(!("doneDate" in at("bucketList/q")!));
  await store.importData(JSON.parse(JSON.stringify(await store.exportAllData())));
  const [again] = await store.get(bucketListQ);
  assert.deepEqual([again.status, again.doneDate, again.deadline], ["done", undefined, "2020-08-01"]);
});
