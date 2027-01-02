// sukulog の「AIに聞く」：鍵は外に出ない・渡すのは成長の記録だけ・履歴は自分の分だけ・使いすぎない（functions/familyAsk.js）。記録は全部作りもの
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

/* eslint-disable @typescript-eslint/no-explicit-any */
const require = createRequire(import.meta.url);
const { createFamily } = require("../functions/family.js") as { createFamily: (d: any) => (req: any) => Promise<any> };
const { geminiWith, bookOf, rowsOf, PER_PERSON, PER_DAY } = require("../functions/familyAsk.js") as any;

const OWNER = "owner-uid";
const NOW = Date.parse("2027-01-02T12:00:00Z");
type Data = Record<string, any>;

const setup = (over: Record<string, Data> = {}, gemini?: (key: string, system: string, text: string) => any) => {
  const store = new Map<string, Data>(
    Object.entries({
      "settings/growthShare": { value: { me: "パパ", people: [{ id: "p-yuki", name: "ゆき", email: "yuki@example.com" }, { id: "p-midori", name: "みどり", email: "midori@example.com" }, { id: "p-old", name: "外した人", email: "old@example.com", removedAt: 1 }] } },
      "settings/geminiKey": { value: " SECRET-KEY " },
      "settings/todos": { value: [{ title: "SECRET-TODO" }] },
      "settings/daySwitches": { value: "SECRET-SWITCH" },
      "diaryMonths/2026-12": { entries: [{ text: "SECRET-DIARY" }] },
      "moneyMonths/2026-12": { rows: ["SECRET-MONEY"] },
      "legacies/x": { text: "SECRET-LETTER" },
      "selfAsk/q1": { q: "SECRET-QUESTION", answer: "SECRET-ANSWER" },
      "familyMembers/a": { id: "a", name: "花子", birthDate: "2017-10-01", memo: "SECRET-MEMO" },
      "familyMembers/b": { id: "b", name: "太郎", birthDate: "2021-08-20" },
      "familyMembers/w": { id: "w", name: "SECRET-PARTNER", role: "partner" },
      "growthLogs/g1": { id: "g1", childId: "b", date: "2026-10-04", content: "自転車に乗れた\n公園で3回目に 電話は090-1234-5678", tags: ["skill"], createdAt: 1, hidden: "SECRET-FIELD" },
      "growthLogs/g2": { id: "g2", childId: "a", date: "2025-11-15", content: "発表会で最後まで弾けた", tags: ["event"], createdAt: 2, photos: [{ ref: "SECRET-DRIVE|SECRET-SMALL", w: 1, h: 1 }] },
      "works/w1": { id: "w1", childId: "b", nendo: 2025, kind: "art", photos: [{ ref: "SECRET-DRIVE2", w: 4, h: 3 }], note: "おうちまで おくってるところ", createdAt: 3, by: "p-midori", byName: "みどり" },
      "workWords/k1": { id: "k1", workId: "w1", text: "すてきだね", createdAt: 4, by: "p-yuki", byName: "ゆき" },
      ...over,
    }).map(([k, v]) => [`users/${OWNER}/${k}`, v]),
  );
  const snap = (p: string): any => ({ id: p.split("/").pop(), ref: doc(p), exists: store.has(p), data: () => store.get(p), get: (k: string) => store.get(p)?.[k] });
  const read: string[] = [];
  const doc = (p: string): any => ({ path: p, get: async () => (read.push(p), snap(p)), set: async (v: Data) => void store.set(p, structuredClone(v)), delete: async () => void store.delete(p) });
  const collection = (n: string): any => ({ limit: () => collection(n), get: async () => (read.push(n), { docs: [...store.keys()].filter((p) => p.startsWith(`${n}/`)).map(snap) }) });
  const runTransaction = async (fn: any): Promise<any> => {
    const later: Array<() => Promise<void>> = [];
    const out = await fn({ get: (r: any) => r.get(), delete: (r: any) => later.push(() => r.delete()), set: (r: any, v: Data) => later.push(() => r.set(v)) });
    for (const f of later) await f();
    return out;
  };
  const sent: Array<{ key: string; system: string; text: string }> = [];
  const clock = { now: NOW };
  const say = gemini ?? (() => ({ text: JSON.stringify({ answer: "2026年10月4日、5歳のときだよ", refs: ["r1", "r99", "r1"] }), input: 1200, output: 300, model: "gemini-3.8-flash" }));
  const verify = async (t: string): Promise<any> => (t === "owner" ? { uid: OWNER } : { uid: t, email: `${t}@example.com`, email_verified: true, firebase: { sign_in_provider: "google.com" } });
  const logs: unknown[] = [];
  const api = createFamily({ db: { doc, collection, runTransaction }, verify, drive: {}, owner: OWNER, now: () => clock.now, newId: () => "n", gemini: async (key: string, system: string, text: string) => (sent.push({ key, system, text }), say(key, system, text)) });
  const call = (who: string, method: string, path: string, json?: Data) => api({ method, path: `/api/${path}`, token: who, json, query: {} }) as Promise<{ status: number; json: any }>;
  return { store, sent, read, clock, logs, call, rows: (t: string) => [...store].filter(([k]) => k.startsWith(`users/${OWNER}/${t}/`)).map(([, v]) => v) };
};

test("聞くと、成長の記録だけを渡して答える。鍵・日記・お金・ドライブの id は、どこにも出ない", async () => {
  const t = setup();
  const r = await t.call("yuki", "POST", "ask", { id: "q1", q: "自転車に乗れたのはいつ？" });
  assert.deepEqual([r.status, r.json.item.answer, r.json.item.refs, r.json.left], [200, "2026年10月4日、5歳のときだよ", ["log-g1"], PER_PERSON - 1]);
  const [{ key, text, system }] = t.sent;
  assert.equal(key, "SECRET-KEY");
  assert.ok(!/SECRET/.test(text + system), (text + system).match(/.{20}SECRET.{20}/)?.[0]);
  assert.ok(!/SECRET|g1\b.*g1|p-yuki/.test(JSON.stringify(r.json).replace("log-g1", "")));
  for (const x of ["r1 2026-10-04 太郎 5歳1ヶ月 年中 [能力] 自転車に乗れた", "花子 8歳1ヶ月 小2 [行事] 発表会で最後まで弾けた （写真1枚）", "2025年度（日付は不明） 太郎 年少 [絵] おうちまで おくってるところ （写真1枚） （みどりが残した） ひとこと：ゆき「すてきだね」", "花子（2017-10-01生まれ）", "質問：自転車に乗れたのはいつ？"]) assert.ok(text.includes(x), `${x}\n---\n${text}`);
  assert.ok(!text.includes("090-1234"));
  assert.ok(!t.read.some((p) => /diary|money|legac|selfAsk|todos|daySwitches|lifeLogs/.test(p)), "関係ない所を読んだ");
  const [saved] = t.rows("familyAsk");
  assert.deepEqual([saved.by, saved.q, saved.pending, saved.usage], ["p-yuki", "自転車に乗れたのはいつ？", undefined, { input: 1200, output: 300, model: "gemini-3.8-flash" }]);
  assert.equal(t.rows("selfAsk").length, 1, "MYME の履歴には足さない");
  const all = await t.call("yuki", "GET", "all");
  assert.equal(all.json.ask, true);
  assert.ok(!JSON.stringify(all.json).includes("SECRET"));
});
test("招待していない人・外した人には、何も読まず、AI も呼ばない", async () => {
  const t = setup();
  for (const who of ["old", "stranger"]) for (const [m, p, b] of [["GET", "ask"], ["POST", "ask", { id: "x", q: "x" }], ["DELETE", "ask/x"]] as const) assert.deepEqual(await t.call(who, m, p, b), { status: 403, json: { error: "not-invited" } });
  assert.equal(t.sent.length, 0);
  assert.ok(!t.read.some((p) => /geminiKey|growthLogs|familyAsk/.test(p)));
});
test("前に聞いたことは、聞いた人だけ。本人（持ち主）にも家族の分は見えない。消せるのも自分の分だけ", async () => {
  const t = setup();
  await t.call("yuki", "POST", "ask", { id: "q1", q: "ゆきの質問" });
  await t.call("owner", "POST", "ask", { id: "q2", q: "パパの質問" });
  const seen = async (who: string) => (await t.call(who, "GET", "ask")).json.items.map((x: any) => x.q);
  assert.deepEqual([await seen("yuki"), await seen("owner"), await seen("midori")], [["ゆきの質問"], ["パパの質問"], []]);
  assert.ok(!JSON.stringify((await t.call("owner", "GET", "ask")).json).includes("SECRET"));
  for (const who of ["owner", "midori"]) assert.equal((await t.call(who, "DELETE", "ask/q1")).status, 403);
  // 番号を知っていても、ほかの人の質問の続きにも、上書きにもならない
  await t.call("midori", "POST", "ask", { id: "q3", q: "つづき", talk: "q1" });
  assert.ok(!t.sent.at(-1)!.text.includes("ゆきの質問"));
  assert.deepEqual(await t.call("midori", "POST", "ask", { id: "q1", q: "横取り" }), { status: 409, json: { error: "taken" } });
  assert.equal((await t.call("yuki", "DELETE", "ask/q1")).status, 200);
  assert.deepEqual(await seen("yuki"), []);
});
test("続けて聞くと、自分の前のやりとりも渡る", async () => {
  const t = setup();
  await t.call("yuki", "POST", "ask", { id: "q1", q: "はじめの質問" });
  t.clock.now += 1000;
  const r = await t.call("yuki", "POST", "ask", { id: "q2", q: "そのときは？", talk: "q1" });
  assert.equal(r.json.item.talk, "q1");
  assert.match(t.sent[1].text, /ここまでのやりとり.*\n質問：はじめの質問\n答え：2026年10月4日/);
});
test("同じ質問が2回届いても、AI に聞くのは1回。待っている間は「待って」", async () => {
  let go = (): void => undefined;
  const t = setup({}, () => new Promise((ok) => (go = () => ok({ text: '{"answer":"はい","refs":[]}' }))));
  const first = t.call("yuki", "POST", "ask", { id: "q1", q: "あ" });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(await t.call("yuki", "POST", "ask", { id: "q1", q: "あ" }), { status: 409, json: { error: "waiting" } });
  assert.deepEqual((await t.call("yuki", "GET", "ask")).json, { items: [], waiting: ["q1"], left: PER_PERSON - 1 });
  go();
  assert.equal((await first).json.item.answer, "はい");
  assert.equal((await t.call("yuki", "POST", "ask", { id: "q1", q: "あ" })).json.item.answer, "はい");
  assert.equal(t.sent.length, 1);
});
test("回数の限り：1人の分と、全員の分。次の日にまた聞ける。答えられなかった分は数えない", async () => {
  let fail: string | null = null;
  const t = setup({}, () => {
    if (fail) throw Object.assign(new Error("x"), { code: fail });
    return { text: '{"answer":"はい","refs":[]}' };
  });
  let n = 0;
  const ask = (who: string) => t.call(who, "POST", "ask", { id: `q${n++}`, q: "あ" });
  for (const [code, status, error] of [["busy", 503, "busy"], ["key", 409, "key"], ["failed", 500, "failed"]] as const) {
    fail = code;
    assert.deepEqual(await ask("yuki"), { status, json: { error } });
  }
  fail = null;
  assert.equal(t.rows("familyAsk").length, 0);
  for (let i = 0; i < PER_PERSON; i++) assert.equal((await ask("yuki")).status, 200, String(i));
  const calls = t.sent.length;
  assert.deepEqual(await ask("yuki"), { status: 429, json: { error: "enough" } });
  for (let i = 0; i < PER_DAY - PER_PERSON; i++) assert.equal((await ask(i % 2 ? "midori" : "owner")).status, 200);
  assert.equal((await ask("midori")).status, 429, "全員の分");
  assert.equal(t.sent.length, calls + PER_DAY - PER_PERSON);
  t.clock.now += 24 * 3600_000;
  assert.equal((await ask("yuki")).status, 200);
});
test("鍵が無ければ、入口も出さず、聞いても断る。変な質問も断る", async () => {
  const t = setup({ "settings/geminiKey": { value: "" } });
  assert.equal((await t.call("yuki", "GET", "all")).json.ask, false);
  assert.deepEqual(await t.call("yuki", "POST", "ask", { id: "q", q: "あ" }), { status: 409, json: { error: "no-key" } });
  const u = setup();
  for (const b of [{}, { id: "q" }, { id: "q", q: "  " }, { id: "../x", q: "あ" }, { id: "q", q: "あ", talk: "a/b" }, { id: "q", q: "あ".repeat(301) }]) assert.equal((await u.call("yuki", "POST", "ask", b)).status, 400);
  assert.equal(u.sent.length, 0);
});
test("記録がとても多い時：質問に近いものは全文、ほかは短く。限りを超えない。番号は元の記録に戻せる", () => {
  const logs = Array.from({ length: 2000 }, (_, i) => ({ id: `n${i}`, childId: "a", date: `20${10 + (i % 17)}-0${1 + (i % 9)}-1${i % 10}`, content: i === 1234 ? "はじめて逆上がりができた。とても うれしそうだった。".repeat(4) : `ふつうの記録${i}。${"きょうの できごと。".repeat(12)}`, tags: ["daily"] }));
  const rows = rowsOf({ children: [{ id: "a", name: "花子", birthDate: "2009-10-01" }], logs, works: [], words: [] });
  const book = bookOf(rows, "逆上がりはいつできた？");
  assert.ok(book.text.length <= 30_000, String(book.text.length));
  const line = book.text.split("\n").find((l: string) => l.includes("逆上がり"))!;
  assert.ok(line.includes("うれしそうだった。はじめて"), "全文でない");
  assert.equal(book.keys.get(line.split(" ")[0]), "log-n1234");
  assert.ok(book.left > 0 && book.keys.size + book.left === 2000);
});
test("AI の呼び方：鍵はヘッダーだけ。断られた時も、鍵や中身をエラーに入れない", async () => {
  const seen: any[] = [];
  const reply = (status: number, body: unknown) => async (url: string, init: any) => (seen.push([url, init]), { ok: status === 200, status, json: async () => body, text: async () => JSON.stringify(body) });
  const ok = await geminiWith(reply(200, { candidates: [{ content: { parts: [{ text: "考え", thought: true }, { text: '{"answer":"はい"}' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 7 }, modelVersion: "m" }))("KEY-1", "sys", "text");
  assert.deepEqual(ok, { text: '{"answer":"はい"}', input: 10, output: 12, model: "m" });
  const [url, init] = seen[0];
  assert.ok(!url.includes("KEY-1") && !init.body.includes("KEY-1") && init.headers["x-goog-api-key"] === "KEY-1" && JSON.parse(init.body).store === false);
  for (const [status, body, code] of [[400, "API key not valid", "key"], [403, "referer", "key"], [429, "quota", "busy"], [404, "model", "failed"]] as const) {
    const e = await geminiWith(reply(status, body))("KEY-1", "s", "ひみつの質問").catch((x: Error) => x);
    assert.equal(e.code, code);
    assert.ok(!/KEY-1|ひみつ/.test(String(e.message)));
  }
});
