// 家族用アプリの入口：許した人だけに、成長のことだけを渡す（functions/family.js）
import { fakeVideo } from "./fakeVideo.ts";
import { logWork, writtenBy } from "../src/domain/growth.ts";
import { normalizeGrowthLog } from "../src/domain/models.ts";
import { mayEdit, viewOf, type AllData } from "../src/family/data.ts";
import type { Job } from "../src/family/local.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

/* eslint-disable @typescript-eslint/no-explicit-any */
const require = createRequire(import.meta.url);
const { createFamily, mailKey } = require("../functions/family.js") as { createFamily: (d: any) => (req: any) => Promise<any>; mailKey: (m: string) => string };
const { cleanPhoto } = require("../functions/cleanPhoto.js") as { cleanPhoto: (b: Buffer) => { bytes: Buffer; type: string } | null };

const OWNER = "owner-uid";
type Data = Record<string, any>;

/** にせの Firestore（管理用の部品のうち、使っている分だけ） */
const fakeDb = (seed: Record<string, Data>) => {
  const store = new Map<string, Data>(Object.entries(seed));
  const merge = (a: any, b: any): any => (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in b ? merge(a[k], b[k]) : a[k]])) : b);
  const snap = (path: string) => ({ id: path.split("/").pop()!, ref: doc(path), exists: store.has(path), data: () => store.get(path), get: (k: string) => store.get(path)?.[k] });
  const doc = (path: string): any => ({
    path,
    get: async () => snap(path),
    set: async (v: Data, o?: { merge?: boolean }) => void store.set(path, structuredClone(o?.merge ? merge(store.get(path) ?? {}, v) : v)),
    delete: async () => void store.delete(path),
  });
  const collection = (name: string, max = Infinity, keep: (d: Data) => boolean = () => true): any => ({
    limit: (n: number) => collection(name, n, keep),
    where: (k: string, _op: string, v: number) => collection(name, max, (d) => d[k] < v),
    get: async () => ({ docs: [...store.keys()].filter((p) => p.startsWith(`${name}/`) && !p.slice(name.length + 1).includes("/") && keep(store.get(p)!)).slice(0, max).map(snap) }),
  });
  const runTransaction = async (fn: any): Promise<any> => {
    const later: Array<() => Promise<void>> = [];
    const out = await fn({ get: (r: any) => r.get(), delete: (r: any) => later.push(() => r.delete()), set: (r: any, v: Data) => later.push(() => r.set(v)) });
    for (const f of later) await f();
    return out;
  };
  return { store, db: { doc, collection, runTransaction } };
};

const JPEG = (extra: Buffer[] = [], tail = Buffer.alloc(0)): Buffer => {
  const seg = (m: number, body: Buffer): Buffer => Buffer.concat([Buffer.from([0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1")), ...extra, seg(0xdb, Buffer.alloc(65, 1)), seg(0xda, Buffer.alloc(10, 2)), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4]), Buffer.from([0xff, 0xd9]), tail]);
};
const seg = (m: number, body: Buffer): Buffer => Buffer.concat([Buffer.from([0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
/** 向き6と、場所（のつもりの文字）が入った Exif */
const EXIF = Buffer.concat([Buffer.from("Exif\0\0II*\0\x08\0\0\0", "latin1"), Buffer.from([1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0]), Buffer.from("GPS-SECRET")]);

const setup = (over: Record<string, Data> = {}) => {
  const { db, store } = fakeDb({
    [`users/${OWNER}/settings/growthShare`]: { value: { me: "パパ", people: [{ id: "p-yuki", name: "ゆき", email: "Yu.Ki@gmail.com" }, { id: "p-old", name: "外した人", email: "old@example.com", removedAt: 1 }, { id: "p-midori", name: "みどり", email: "midori@example.com" }] } },
    [`users/${OWNER}/settings/todos`]: { value: [{ title: "SECRET-TODO" }] },
    [`users/${OWNER}/settings/geminiKey`]: { value: "SECRET-KEY" },
    [`users/${OWNER}/diaryMonths/2026-12`]: { entries: [{ text: "SECRET-DIARY" }] },
    [`users/${OWNER}/moneyMonths/2026-12`]: { rows: ["SECRET-MONEY"] },
    [`users/${OWNER}/lifeLogs/l1`]: { title: "SECRET-LIFE" },
    [`users/${OWNER}/familyMembers/b`]: { id: "b", name: "太郎", birthDate: "2021-08-20", role: "child", memo: "SECRET-MEMO" },
    [`users/${OWNER}/familyMembers/a`]: { id: "a", name: "花子", birthDate: "2017-10-01" },
    [`users/${OWNER}/familyMembers/w`]: { id: "w", name: "SECRET-PARTNER", role: "partner" },
    [`users/${OWNER}/growthLogs/g1`]: { id: "g1", childId: "b", date: "2026-10-04", content: "自転車に乗れた", tags: ["skill"], createdAt: 1, hidden: "SECRET-FIELD" },
    [`users/${OWNER}/works/w1`]: { id: "w1", childId: "b", date: "2026-11-28", kind: "art", photos: [{ ref: "DRIVEfull|DRIVEsmall", w: 4, h: 3 }, { ref: "pending:x", w: 1, h: 1 }], createdAt: 2 },
    [`users/${OWNER}/works/w2`]: { id: "w2", childId: "a", nendo: 2025, kind: "craft", photos: [{ ref: "HEICfull", w: 4, h: 3, type: "image/heic" }], createdAt: 3, by: "p-midori", byName: "みどり" },
    ...Object.fromEntries(["s1", "s2", "s3"].map((s) => [`users/${OWNER}/workSlots/${s}`, { at: 1 }])),
    ...over,
  });
  const files = new Map<string, Buffer>([["DRIVEfull", JPEG([seg(0xe1, EXIF)], Buffer.from("MOTION-VIDEO"))], ["DRIVEsmall", JPEG()], ["HEICfull", Buffer.from("\0\0\0\x18ftypheic-GPS-SECRET", "latin1")], ["s1", Buffer.alloc(0)], ["s2", Buffer.alloc(0)], ["s3", Buffer.alloc(0)]]);
  const names = new Map<string, string>();
  const calls: string[] = [];
  let lose = false;
  let shut = false;
  const no = (): Promise<never> => Promise.reject(Object.assign(new Error("File not found"), { response: { status: 404 } }));
  const drive = {
    size: async (id: string) => files.get(id)?.length ?? -1,
    read: async (id: string) => (calls.push(`read ${id}`), shut ? no() : files.get(id) ?? Promise.reject(new Error("無い"))),
    range: async (id: string, a: number, z: number) => (calls.push(`range ${id} ${a}-${z}`), shut ? no() : files.has(id) ? files.get(id)!.subarray(a, z) : Promise.reject(new Error("無い"))),
    preview: async () => (calls.push("preview"), shut ? no() : JPEG([seg(0xe1, EXIF)])),
    start: async (id: string, name: string) => (names.set(id, name), `https://session/${id}`),
    state: async (url: string, total: number) => { const n = files.get(url.split("/").pop()!)!.length; return { at: n, done: n === total }; },
    put: async (url: string, b: Buffer, at: number, total: number) => {
      const id = url.split("/").pop()!;
      const cur = files.get(id)!;
      assert.equal(cur.length, at);
      files.set(id, Buffer.concat([cur, b]));
      if (lose) { lose = false; throw new Error("返事が届かない"); }
      return { at: at + b.length, done: at + b.length === total };
    },
  };
  const users: Record<string, Data> = {
    owner: { uid: OWNER, email: "me@example.com", email_verified: true, firebase: { sign_in_provider: "google.com" } },
    ...Object.fromEntries(Object.entries({ yuki: "yuki@gmail.com", midori: "midori@example.com", old: "old@example.com", stranger: "stranger@example.com" }).map(([k, email]) => [k, { uid: `u-${k}`, email, email_verified: true, firebase: { sign_in_provider: "google.com" } }])),
    unverified: { uid: "x1", email: "midori@example.com", email_verified: false, firebase: { sign_in_provider: "google.com" } },
    password: { uid: "x2", email: "midori@example.com", email_verified: true, firebase: { sign_in_provider: "password" } },
    nomail: { uid: "x3", email_verified: true, firebase: { sign_in_provider: "google.com" } },
  };
  let n = 0;
  let clock = Date.UTC(2026, 11, 29, 3);
  const api = createFamily({ db, drive, owner: OWNER, now: () => clock, newId: () => `up-${++n}-xxxx`, verify: async (t: string) => users[t] ?? Promise.reject(new Error("bad token")) });
  const call = (who: string | null, method: string, path: string, body?: any, query: Data = {}) => api({ method, path: `/api/${path}`, query, token: who ?? "", json: Buffer.isBuffer(body) ? null : body, raw: Buffer.isBuffer(body) ? body : undefined });
  const send = async (who: string, bytes: Buffer, small = false): Promise<string> => {
    const up = await call(who, "POST", "upload", { size: bytes.length, type: "image/jpeg", small });
    assert.equal(up.status, 200);
    assert.equal((await call(who, "PUT", `upload/${up.json.id}`, bytes, { at: "0" })).json.done, true);
    return up.json.id as string;
  };
  return { call, store, files, names, calls, send, later: (ms: number) => void (clock += ms), loseNext: () => void (lose = true), shut: () => void (shut = true) };
};

/** どの写真かの印（中身から決まる文字）を外して比べる */
const noKey = (photos: Data[]): Data[] => photos.map(({ k, ...p }) => (assert.match(k, /^[\w-]{12}$/), p));
const W = (id: string, photos: Data[], over: Data = {}): Data => ({ id, childId: "b", date: "2026-12-29", kinds: ["art"], photos, ...over });

test("許していない人・外した人・確認できない人には、どの道でも何も渡さず、何も変えない", async () => {
  const s = setup();
  const before = JSON.stringify([...s.store]);
  const roads: Array<[string, string, any?]> = [["GET", "all"], ["GET", "photo/w1/0/s"], ["GET", "photo/w1/0/l"], ["GET", "photo/none/0/s"], ["POST", "upload", { size: 10 }], ["GET", "upload/up-1-xxxx"], ["PUT", "upload/up-1-xxxx", Buffer.from("x")], ["POST", "works", W("new", [])], ["PUT", "works/w1", {}], ["DELETE", "works/w1"], ["POST", "words", { id: "x", workId: "w1", text: "y" }], ["DELETE", "words/x"], ["GET", "nothing"], ["GET", ""]];
  for (const who of [null, "bad", "stranger", "old", "unverified", "password", "nomail"])
    for (const [m, p, b] of roads) {
      const r = await s.call(who, m, p, b);
      assert.deepEqual(r, who === null || who === "bad" ? { status: 401, json: { error: "login" } } : { status: 403, json: { error: "not-invited" } }, `${who} ${m} ${p}`);
    }
  assert.equal(JSON.stringify([...s.store]), before);
  assert.deepEqual(s.calls, []);
});

test("一覧が無い・こわれている時は、だれも入れない。外したらその場で入れなくなる", async () => {
  for (const value of [undefined, null, {}, { people: "x" }, { people: [null, {}, { id: "p", email: "" }, { id: 3, email: "yuki@gmail.com" }] }]) assert.equal((await setup({ [`users/${OWNER}/settings/growthShare`]: { value } as Data }).call("yuki", "GET", "all")).status, 403);
  const s = setup();
  assert.equal((await s.call("yuki", "GET", "all")).status, 200);
  const share = s.store.get(`users/${OWNER}/settings/growthShare`)!;
  share.value.people[0].removedAt = 5;
  assert.equal((await s.call("yuki", "GET", "all")).status, 403);
  assert.equal((await s.call("yuki", "GET", "photo/w1/0/s")).status, 403);
});

test("渡すのは成長のことだけ。日記・お金・鍵・ドライブの id・ほかの人のメールは入らない", async () => {
  const s = setup();
  const r = await s.call("yuki", "GET", "all");
  const all = JSON.stringify(r.json);
  assert.doesNotMatch(all, /SECRET|DRIVE|HEICfull|pending|example\.com|gmail|p-midori/);
  assert.deepEqual(r.json.me, { id: "p-yuki", name: "ゆき" });
  assert.deepEqual(r.json.children.map((c: Data) => c.name), ["花子", "太郎"]);
  assert.deepEqual(noKey(r.json.works[0].photos), [{ ref: "w1/0", w: 4, h: 3 }, { ref: "w1/1", w: 1, h: 1, wait: true }]);
  assert.equal(r.json.works[1].byName, "みどり");
  assert.equal(r.json.works[1].mine, undefined);
  assert.deepEqual(Object.keys(r.json).sort(), ["ask", "canAdd", "children", "logs", "me", "ready", "words", "works"]);
  assert.ok(s.store.get(`users/${OWNER}/settings/growthShareSeen`)!.value["p-yuki"]);
  assert.equal((await s.call("midori", "GET", "all")).json.works[1].mine, true);
});

test("写真は作品の番号でだけ頼める。撮った場所と、うしろの動画は外して渡す", async () => {
  const s = setup();
  const l = await s.call("yuki", "GET", "photo/w1/0/l");
  assert.equal(l.type, "image/jpeg");
  assert.equal(l.bytes.includes("GPS-SECRET"), false);
  assert.equal(l.bytes.includes("MOTION"), false);
  assert.ok(l.bytes.includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])), "向きが残っていない");
  assert.equal((await s.call("yuki", "GET", "photo/w1/0/s")).status, 200);
  // HEIC は外し方が分からないので、元のままでは渡さない
  const h = await s.call("yuki", "GET", "photo/w2/0/l");
  assert.equal(h.type, "image/jpeg");
  assert.equal(h.bytes.includes("GPS-SECRET"), false);
  for (const p of ["photo/w1/1/s", "photo/w1/9/s", "photo/DRIVEfull/0/l", "photo/none/0/s", "photo/w1/0/x", "photo/w1/-1/s", "photo/w1/0/s/x", "photo/../settings/s", "photo/w1%2F..%2F/0/s"]) assert.equal((await s.call("yuki", "GET", p)).status, 404, p);
});

test("写真を入れる：空のファイルに書き、だれが入れたかが残る。同じものを2回送っても1つ", async () => {
  const s = setup();
  const pic = JPEG([seg(0xe1, EXIF)]);
  const [full, small] = [await s.send("yuki", pic), await s.send("yuki", JPEG(), true)];
  const body = W("w-new", [{ full, small, w: 100, h: 50 }], { kinds: ["writing", "art", "なにか"], note: " はじめて " , by: "p-midori", byName: "うそ" });
  const sent = await s.call("yuki", "POST", "works", body);
  assert.deepEqual([sent.status, sent.json.ok, sent.json.keys.length], [200, true, 1]);
  assert.deepEqual(await s.call("yuki", "POST", "works", body), { status: 200, json: { ok: true } });
  const w = s.store.get(`users/${OWNER}/works/w-new`)!;
  assert.deepEqual({ ...w, photos: w.photos.length, createdAt: 0 }, { id: "w-new", childId: "b", date: "2026-12-29", kind: "art", kinds: ["art", "writing"], note: "はじめて", photos: 1, createdAt: 0, by: "p-yuki", byName: "ゆき" });
  const ids = w.photos[0].ref.split("|");
  assert.deepEqual(s.files.get(ids[0]), pic, "元のファイルのままドライブに残る");
  assert.match(s.names.get(ids[0])!, /^2026-12-29_ゆき_.*\.jpg$/);
  assert.equal([...s.store.keys()].filter((k) => k.startsWith("familyUploads/")).length, 0);
  assert.equal([...s.store.keys()].filter((k) => k.includes("/workSlots/")).length, 1);
  assert.equal((await s.call("midori", "POST", "works", body)).status, 409);
  // 空きが足りなくなったら、入れられないと分かる
  assert.equal((await s.call("yuki", "GET", "all")).json.canAdd, false);
  await s.send("yuki", pic);
  assert.deepEqual(await s.call("yuki", "POST", "upload", { size: 5 }), { status: 503, json: { error: "full" } });
});

test("途中で切れても続きから。写真でないもの・大きすぎるもの・ほかの人の写真は受け取らない", async () => {
  const s = setup();
  const pic = Buffer.concat([JPEG().subarray(0, -2), Buffer.alloc(300 * 1024, 7), Buffer.from([0xff, 0xd9])]);
  const { id } = (await s.call("yuki", "POST", "upload", { size: pic.length })).json;
  const first = pic.subarray(0, 256 * 1024);
  s.loseNext();
  assert.equal((await s.call("yuki", "PUT", `upload/${id}`, first, { at: "0" })).status, 500);
  assert.deepEqual((await s.call("yuki", "GET", `upload/${id}`)).json, { at: first.length, done: false });
  assert.deepEqual((await s.call("yuki", "PUT", `upload/${id}`, first, { at: "0" })).json, { at: first.length, done: false }); // 同じ所をもう一度送っても、二重に書かない
  assert.equal((await s.call("midori", "PUT", `upload/${id}`, pic.subarray(first.length), { at: String(first.length) })).status, 404);
  assert.equal((await s.call("yuki", "POST", "works", W("early", [{ full: id, w: 1, h: 1 }]))).status, 400); // 上がりきる前
  assert.deepEqual((await s.call("yuki", "PUT", `upload/${id}`, pic.subarray(first.length), { at: String(first.length) })).json, { at: pic.length, done: true });
  assert.equal((await s.call("midori", "POST", "works", W("steal", [{ full: id, w: 1, h: 1 }]))).status, 404);
  assert.equal((await s.call("yuki", "POST", "works", W("twice", [{ full: id, small: id, w: 1, h: 1 }]))).status, 400);
  assert.equal((await s.call("yuki", "POST", "works", W("drive", [{ full: "DRIVEfull", w: 1, h: 1 }]))).status, 404); // ドライブの id を直に書いてもだめ
  const bad = (await s.call("yuki", "POST", "upload", { size: 12 })).json.id;
  assert.equal((await s.call("yuki", "PUT", `upload/${bad}`, Buffer.from("<html></html").subarray(0, 12), { at: "0" })).status, 400);
  for (const size of [0, -1, 1.5, 61 * 1024 * 1024, "5"]) assert.equal((await s.call("yuki", "POST", "upload", { size })).status, 400);
});

test("中身のあるファイルには、空きの一覧に入っていても書かない。やめた分の空きは戻る", async () => {
  const s = setup();
  s.files.set("s1", Buffer.from("だいじな写真"));
  for (let i = 0; i < 2; i++) await s.call("yuki", "POST", "upload", { size: 5 });
  await s.call("yuki", "POST", "upload", { size: 5 });
  assert.equal(s.files.get("s1")!.toString(), "だいじな写真");
  assert.equal(s.names.has("s1"), false);
  s.later(9 * 24 * 3600_000);
  assert.equal((await s.call("yuki", "POST", "upload", { size: 5 })).status, 200);
  assert.equal([...s.store.keys()].filter((k) => k.includes("/workSlots/")).length, 1);
});

test("直す・消すは自分が入れたものだけ。文の記録・ほかの人の作品・持ち主の作品は動かせない", async () => {
  const s = setup();
  const next = { childId: "a", nendo: 2024, kinds: ["craft"], note: "直した" };
  for (const id of ["w1", "w2"]) {
    assert.equal((await s.call("yuki", "PUT", `works/${id}`, next)).status, 403);
    assert.equal((await s.call("yuki", "DELETE", `works/${id}`)).status, 403);
  }
  assert.equal((await s.call("yuki", "DELETE", "works/none")).status, 404);
  assert.equal((await s.call("midori", "PUT", "works/w2", next)).status, 200);
  assert.deepEqual(s.store.get(`users/${OWNER}/works/w2`), { id: "w2", photos: [{ ref: "HEICfull", w: 4, h: 3, type: "image/heic" }], createdAt: 3, by: "p-midori", byName: "みどり", childId: "a", nendo: 2024, kind: "craft", note: "直した" });
  for (const bad of [{ childId: "w" }, { childId: "だれ" }, { nendo: undefined, date: "2026-02-31" }, { nendo: undefined, date: "2099-01-01" }, { kinds: [] }, { kinds: "art" }]) assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal((await s.call("midori", "DELETE", "works/w2")).status, 200);
  assert.ok(s.files.has("HEICfull"), "ドライブの写真は残る");
});

test("ひとこと：名前はサーバーが付ける。消せるのは自分のだけ", async () => {
  const s = setup();
  assert.equal((await s.call("yuki", "POST", "words", { id: "c1", workId: "w1", text: " すてきだね ", byName: "うそ" })).status, 200);
  assert.equal((await s.call("owner", "POST", "words", { id: "c2", workId: "w1", text: "ありがとう" })).status, 200);
  assert.deepEqual((await s.call("midori", "GET", "all")).json.words.map((x: Data) => [x.name, x.text, x.mine]), [["ゆき", "すてきだね", undefined], ["パパ", "ありがとう", undefined]]);
  for (const b of [{ id: "c3", workId: "none", text: "x" }, { id: "c3", workId: "w1", text: "  " }, { id: "a/b", workId: "w1", text: "x" }]) assert.notEqual((await s.call("yuki", "POST", "words", b)).status, 200);
  assert.equal((await s.call("midori", "DELETE", "words/c1")).status, 403);
  assert.equal((await s.call("yuki", "DELETE", "words/c2")).status, 403);
  assert.equal((await s.call("yuki", "DELETE", "words/c1")).status, 200);
});

test("メールの書き方のゆれ・写真の中身の外し方", () => {
  assert.equal(mailKey(" Yu.Ki@GMAIL.com "), "yuki@gmail.com");
  assert.equal(mailKey("yuki@googlemail.com"), "yuki@gmail.com");
  assert.equal(mailKey("a.b@example.com"), "a.b@example.com");
  assert.equal(mailKey("こわれた"), "");
  assert.equal(cleanPhoto(JPEG().subarray(0, 40)), null); // 途中で切れている
  assert.equal(cleanPhoto(Buffer.from("<svg onload=alert(1)>")), null);
  const chunk = (t: string, d: Buffer): Buffer => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, Buffer.alloc(4)]); };
  const png = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", Buffer.alloc(13)), chunk("tEXt", Buffer.from("SECRET")), chunk("eXIf", Buffer.from("SECRET")), chunk("IDAT", Buffer.from("え")), chunk("IEND", Buffer.alloc(0)), Buffer.from("SECRET")]);
  assert.equal(cleanPhoto(png)!.bytes.includes("SECRET"), false);
  const part = (t: string, d: Buffer): Buffer => { const l = Buffer.alloc(4); l.writeUInt32LE(d.length); return Buffer.concat([Buffer.from(t), l, d, Buffer.alloc(d.length & 1)]); };
  const inner = Buffer.concat([Buffer.from("WEBP"), part("VP8X", Buffer.from([0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0])), part("VP8 ", Buffer.from("えかき")), part("EXIF", Buffer.from("SECRET"))]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(inner.length);
  const webp = cleanPhoto(Buffer.concat([Buffer.from("RIFF"), len, inner]))!;
  assert.equal(webp.bytes.includes("SECRET"), false);
  assert.equal(webp.bytes.readUInt32LE(4), webp.bytes.length - 8);
});

test("用意がまだ・ドライブに断られた時は、そうと分かる返事をする", async () => {
  const s = setup();
  const share = `users/${OWNER}/settings/growthShare`;
  assert.equal((await s.call("yuki", "GET", "all")).json.ready, false);
  assert.equal((await s.call("owner", "GET", "all")).json.owner, true);
  s.store.set(share, { value: { ...(s.store.get(share) as any).value, folderId: "F-SECRET" } });
  const r = await s.call("yuki", "GET", "all");
  assert.equal(r.json.ready, true);
  assert.ok(!JSON.stringify(r.json).includes("F-SECRET"));
  assert.equal(r.json.owner, undefined);
  s.files.delete("DRIVEsmall");
  assert.deepEqual((await s.call("yuki", "GET", "photo/w1/0/s")).json, { error: "none" });
  s.shut();
  for (const size of ["s", "l"]) assert.deepEqual(await s.call("yuki", "GET", `photo/w1/0/${size}`), { status: 404, json: { error: "closed" } });
});

test("写真の付いた文の記録：ドライブの id を出さずに渡す。写真とひとことは log- で頼める。家族は log- の作品を作れない", async () => {
  const s = setup({ [`users/${OWNER}/growthLogs/p1`]: { id: "p1", childId: "b", date: "2026-12-20", content: "ピアノ発表会！", tags: ["event"], photos: [{ ref: "DRIVEfull|DRIVEsmall", w: 4, h: 3 }, { ref: "pending:x", w: 1, h: 1 }], createdAt: 5 } });
  const all = await s.call("yuki", "GET", "all");
  const g = all.json.logs.find((x: Data) => x.id === "p1");
  assert.deepEqual(noKey(g.photos), [{ ref: "log-p1/0", w: 4, h: 3 }, { ref: "log-p1/1", w: 1, h: 1, wait: true }]);
  assert.ok(!JSON.stringify(all.json).includes("DRIVE"));
  for (const size of ["s", "l"]) {
    const r = await s.call("yuki", "GET", `photo/log-p1/0/${size}`);
    assert.equal(r.status, 200);
    assert.ok(!r.bytes.includes("GPS"));
  }
  for (const p of ["photo/log-p1/1/s", "photo/log-none/0/s", "photo/log-/0/s", "photo/p1/0/s", "photo/log-w1/0/s"]) assert.equal((await s.call("yuki", "GET", p)).status, 404, p);
  assert.equal((await s.call("stranger", "GET", "photo/log-p1/0/s")).status, 403);
  assert.equal((await s.call("yuki", "POST", "words", { id: "c1", workId: "log-p1", text: "すてき" })).status, 200);
  assert.equal((await s.call("yuki", "POST", "words", { id: "c2", workId: "log-none", text: "x" })).status, 404);
  assert.equal((await s.call("yuki", "POST", "words", { id: "c3", workId: "log-", text: "x" })).status, 400);
  assert.equal((await s.call("yuki", "POST", "works", W("log-p1", []))).json.error, "id");
  assert.equal((await s.call("yuki", "DELETE", "works/log-p1")).status, 404);
});

test("動画：場所を外して少しずつ渡す。招待していない人・外せない形・はみ出した頼み方には渡さない", async () => {
  const { file } = fakeVideo({});
  const s = setup({ [`users/${OWNER}/growthLogs/m1`]: { id: "m1", childId: "b", date: "2026-12-20", content: "発表会", tags: [], photos: [{ ref: "DRIVEmovie|DRIVEsmall", w: 16, h: 9, type: "video/quicktime" }, { ref: "DRIVEfull|DRIVEsmall", w: 4, h: 3 }, { ref: "DRIVEodd|DRIVEsmall", w: 16, h: 9, type: "video/mp4" }, { ref: "pending:v", w: 1, h: 1, type: "video/mp4" }] } });
  s.files.set("DRIVEmovie", file);
  s.files.set("DRIVEodd", Buffer.from("SECRET-GPS いろいろ".repeat(9)));
  const all = await s.call("yuki", "GET", "all");
  assert.deepEqual(noKey(all.json.logs.find((x: Data) => x.id === "m1").photos)[0], { ref: "log-m1/0", w: 16, h: 9, type: "video/quicktime" });
  assert.deepEqual((await s.call("yuki", "GET", "photo/log-m1/0/i")).json, { size: file.length });
  const parts: Buffer[] = [];
  for (let at = 0; at < file.length; at += 50) {
    const r = await s.call("yuki", "GET", "photo/log-m1/0/v", undefined, { from: String(at), to: String(Math.min(file.length, at + 50)) });
    assert.equal(r.status, 200);
    assert.equal(r.type, "video/mp4");
    parts.push(r.bytes);
  }
  const got = Buffer.concat(parts);
  assert.equal(got.length, file.length);
  assert.doesNotMatch(got.toString("latin1"), /SECRET/);
  assert.match(got.toString("latin1"), /picture-two/);
  assert.equal((await s.call("yuki", "GET", "photo/log-m1/0/s")).status, 200);
  assert.ok(!s.calls.includes("read DRIVEmovie"), "動画を写真として全部読んだ");
  const range = { from: "0", to: "10" };
  for (const w of [null, "stranger", "old", "unverified", "password"]) for (const x of ["i", "v"]) assert.ok([401, 403].includes((await s.call(w, "GET", `photo/log-m1/0/${x}`, undefined, range)).status), `${w}`);
  for (const q of [{}, { from: "0" }, { from: "-1", to: "5" }, { from: "5", to: "5" }, { from: "0", to: String(file.length + 1) }, { from: "0.5", to: "9" }, { from: "x", to: "9" }]) assert.equal((await s.call("yuki", "GET", "photo/log-m1/0/v", undefined, q)).status, 400, JSON.stringify(q));
  for (const p of ["log-m1/1", "log-m1/3", "log-m1/9", "w1/0"]) assert.equal((await s.call("yuki", "GET", `photo/${p}/v`, undefined, range)).status, 404, p);
  const odd = await s.call("yuki", "GET", "photo/log-m1/2/v", undefined, range);
  assert.deepEqual([odd.status, odd.json.error], [415, "cannot-clean"]);
});

test("ドライブで開く動画：見る許しの付いた人にだけ id を渡す。サーバーからは中身を渡さない", async () => {
  const LINKED = { ref: "LINKEDmovie|DRIVEsmall", w: 4, h: 3, type: "video/mp4", linked: true };
  const MUTE = { ref: "MUTEmovie|DRIVEsmall", w: 4, h: 3, type: "video/mp4", mute: true };
  const s = setup({
    [`users/${OWNER}/growthLogs/g2`]: { id: "g2", childId: "a", date: "2026-12-20", content: "発表会", tags: [], createdAt: 5, photos: [LINKED, { ref: "DRIVEfull|DRIVEsmall", w: 4, h: 3 }] },
    [`users/${OWNER}/works/w9`]: { id: "w9", childId: "a", date: "2026-12-20", kind: "art", photos: [MUTE], createdAt: 5 },
    [`users/${OWNER}/videoLooks/LINKEDmovie`]: { people: { "p-yuki": "perm1", "p-old": "perm2" } },
    [`users/${OWNER}/videoLooks/MUTEmovie`]: { people: {}, shut: true },
  });
  const seen = async (who: string) => {
    const r = await s.call(who, "GET", "all");
    const text = JSON.stringify(r.json);
    return { log: r.json?.logs?.find((x: Data) => x.id === "g2")?.photos, work: r.json?.works?.find((x: Data) => x.id === "w9")?.photos, text };
  };
  const yuki = await seen("yuki");
  assert.equal(yuki.log[0].drive, "LINKEDmovie");
  assert.equal(yuki.log[1].drive, undefined);
  assert.equal(yuki.work[0].drive, "");
  assert.doesNotMatch(yuki.text, /MUTEmovie|perm1|perm2|DRIVEfull|DRIVEsmall|videoLooks/);
  const midori = await seen("midori");
  assert.equal(midori.log[0].drive, "");
  assert.doesNotMatch(midori.text, /LINKEDmovie|MUTEmovie/);
  for (const who of ["old", "stranger", "password"]) assert.doesNotMatch((await seen(who)).text, /LINKEDmovie|MUTEmovie/);
  const owner = await seen("owner");
  assert.deepEqual([owner.log[0].drive, owner.work[0].drive], ["LINKEDmovie", "MUTEmovie"]);
  // 絵は出るが、動画の中身はここを通らない
  assert.equal((await s.call("yuki", "GET", "photo/log-g2/0/s")).status, 200);
  for (const who of ["yuki", "owner"]) {
    assert.equal((await s.call(who, "GET", "photo/log-g2/0/i")).status, 404);
    assert.equal((await s.call(who, "GET", "photo/w9/0/v", undefined, { from: "0", to: "10" })).status, 404);
  }
  assert.ok(!s.calls.some((c) => /LINKEDmovie|MUTEmovie/.test(c)), s.calls.join());
});

test("家族が送る動画：写真のふりをした別のものは断る。大きさの限りは動画だけ大きい", async () => {
  const s = setup();
  const { file } = fakeVideo({});
  const up = await s.call("yuki", "POST", "upload", { size: file.length, type: "video/quicktime", small: false });
  assert.equal((await s.call("yuki", "PUT", `upload/${up.json.id}`, file, { at: "0" })).json.done, true);
  const small = await s.send("yuki", JPEG(), true);
  assert.equal((await s.call("yuki", "POST", "works", W("mv1", [{ full: up.json.id, small, w: 16, h: 9 }]))).status, 200);
  assert.equal(s.store.get(`users/${OWNER}/works/mv1`)!.photos[0].type, "video/quicktime");
  assert.ok([...s.names.values()].some((n) => n.endsWith(".mov")));
  assert.equal((await s.call("yuki", "GET", "photo/mv1/0/i")).json.size, file.length);
  const MB = 1024 * 1024;
  assert.equal((await s.call("yuki", "POST", "upload", { size: 501 * MB, type: "video/mp4" })).json.error, "size");
  assert.equal((await s.call("yuki", "POST", "upload", { size: 61 * MB, type: "image/jpeg" })).json.error, "size");
  const bad = await s.call("yuki", "POST", "upload", { size: 20, type: "video/mp4", small: false });
  assert.equal(bad.status, 200);
  assert.equal((await s.call("yuki", "PUT", `upload/${bad.json.id}`, Buffer.from("<script>aaaaaaaaaaaa"), { at: "0" })).json.error, "not-photo");
});

test("印：作品の行事などの印と、日付の無い記録の年度も渡す。sukulog で直しても、ほかの印は消えない", async () => {
  const s = setup();
  const at = `users/${OWNER}/works/w2`;
  s.store.set(at, { ...(s.store.get(at) as Data), marks: ["art", "event"] });
  s.store.set(`users/${OWNER}/growthLogs/gx`, { id: "gx", childId: "a", date: "", nendo: 2024, content: "むかしの話", tags: ["event"], createdAt: 1 });
  const v = (await s.call("midori", "GET", "all")).json as { works: Data[]; logs: Data[] };
  assert.deepEqual(v.works.find((w) => w.id === "w2")?.marks, ["art", "event"]);
  assert.equal(v.logs.find((g) => g.id === "gx")?.nendo, 2024);
  const next = { childId: "a", nendo: 2024, note: "" };
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, kinds: ["craft", "event"] })).status, 200);
  assert.deepEqual([(s.store.get(at) as Data).kind, (s.store.get(at) as Data).marks], ["craft", ["craft", "event"]]);
  // 作品の種類が1つも無くても、ほかの印があれば直せる
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, kinds: ["event"] })).status, 200);
  assert.deepEqual([(s.store.get(at) as Data).kind, (s.store.get(at) as Data).marks], ["art", ["event"]]);
});

test("2人以上の記録：全員を渡し、入れても直しても減らない。子どもの一覧に無い人の印は渡さず、消しもしない", async () => {
  const s = setup();
  const at = `users/${OWNER}/works/w2`;
  const old = s.store.get(at) as Data;
  const [a, b] = ((await s.call("midori", "GET", "all")).json.children as Data[]).map((c) => c.id as string).sort();
  s.store.set(`users/${OWNER}/growthLogs/gx`, { id: "gx", childId: a, childIds: [a, b], date: "2026-12-20", content: "発表会", tags: [], createdAt: 1 });
  s.store.set(at, { ...old, childId: a, childIds: [a, "w", b] }); // w は子どもではない家族
  const v = (await s.call("midori", "GET", "all")).json as { works: Data[]; logs: Data[] };
  const seen = v.works.find((x) => x.id === "w2") as Data;
  assert.deepEqual([seen.childId, seen.childIds], [a, [a, b]]);
  assert.deepEqual(v.logs.find((g) => g.id === "gx")?.childIds, [a, b]);
  assert.equal("childIds" in (v.works.find((x) => x.id === "w1") as Data), false);
  const whose = (): unknown[] => [(s.store.get(at) as Data).childId, (s.store.get(at) as Data).childIds];
  const next = { nendo: 2024, kinds: ["art"], note: "" };
  // 1人しか知らない前の画面から直しても、2人目は消えない
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, childId: a })).status, 200);
  assert.deepEqual(whose(), [a, [a, "w", b]]);
  // 今の画面：1人外す。一覧に無い人は、見えないまま残る
  const order = ((await s.call("midori", "GET", "all")).json.children as Data[]).map((c) => c.id);
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, childId: b, childIds: [b] })).status, 200);
  assert.deepEqual(whose(), [b, [b, "w"]]);
  s.store.set(at, old);
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, childId: b, childIds: [b, a, a] })).status, 200);
  assert.deepEqual(whose(), [order[0], order]);
  assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, childId: a, childIds: [a] })).status, 200);
  assert.deepEqual(whose(), [a, undefined]);
  for (const childIds of [[], [a, "w"], [a, "だれ"], [a, { x: 1 }]]) assert.equal((await s.call("midori", "PUT", "works/w2", { ...next, childId: a, childIds })).status, 400, JSON.stringify(childIds));
});

test("文だけの記録：一覧にいる人が書ける。直す・消すは、家族は自分の分だけ、本人は全部", async () => {
  const s = setup({
    [`users/${OWNER}/growthLogs/g2`]: { id: "g2", childId: "b", date: "2026-12-01", content: "写真つき", tags: ["event"], photos: [{ ref: "DRIVEfull", w: 4, h: 3 }], createdAt: 5 },
    [`users/${OWNER}/growthLogs/g3`]: { id: "g3", childId: "b", date: "2026-12-02", content: "あとから写真が付いた", tags: [], photos: [{ ref: "DRIVEfull", w: 4, h: 3 }], createdAt: 6, by: "p-yuki", byName: "ゆき" },
  });
  const at = (id: string): Data => s.store.get(`users/${OWNER}/growthLogs/${id}`)!;
  const logs = (): string => JSON.stringify([...s.store].filter(([k]) => k.includes("/growthLogs/")));
  const body = { id: "t1", childIds: ["b", "a"], childId: "b", date: "2026-12-29", tags: ["event", "daily", "知らない"], content: " けんか\n仲直りした ", by: "p-midori", byName: "うそ", createdAt: 9 };
  // 共有していない人・外した人・確認できない人は、何もできない
  let before = logs();
  for (const [who, code] of [["old", 403], ["stranger", 403], ["unverified", 403], ["password", 403], [null, 401]] as const) {
    for (const [m, path] of [["POST", "logs"], ["PUT", "logs/g1"], ["DELETE", "logs/g1"], ["PUT", "logs/none"]] as const) assert.equal((await s.call(who, m, path, body)).status, code, `${who} ${m} ${path}`);
  }
  assert.equal(logs(), before);

  // 家族が書く。名前はサーバーが付けて、送ってきた名前・時刻・知らない印は入れない
  assert.equal((await s.call("yuki", "POST", "logs", body)).status, 200);
  assert.deepEqual({ ...at("t1"), createdAt: 0 }, { id: "t1", childId: "a", childIds: ["a", "b"], date: "2026-12-29", content: "けんか\n仲直りした", tags: ["event", "daily"], createdAt: 0, by: "p-yuki", byName: "ゆき" });
  const made = at("t1").createdAt;
  assert.notEqual(made, 9);
  // v3.26 の画面（photos を送ってこない）：返事が届かず、書き足してもう一度。2つにならず、新しい文になる
  assert.equal((await s.call("yuki", "POST", "logs", { ...body, content: "書き足した" })).status, 200);
  assert.deepEqual([at("t1").content, at("t1").createdAt, at("t1").by, [...s.store.keys()].filter((k) => k.includes("/growthLogs/")).length], ["書き足した", made, "p-yuki", 4]);
  // 本人が書いたものには、名前を付けない
  assert.equal((await s.call("owner", "POST", "logs", { ...body, id: "t2", content: "本人の" })).status, 200);
  assert.ok(!("by" in at("t2")) && !("byName" in at("t2")));

  // みんなに名前つきで見える。中の id・メールは出さない
  const seen = async (who: string, id: string): Promise<Data> => (await s.call(who, "GET", "all")).json.logs.find((g: Data) => g.id === id);
  for (const who of ["owner", "yuki", "midori"]) {
    const g = await seen(who, "t1");
    assert.deepEqual([g.byName, g.by, g.mine], ["ゆき", "family", who === "yuki" ? true : undefined], who);
    assert.deepEqual([(await seen(who, "t2")).byName, (await seen(who, "t2")).mine], [undefined, who === "owner" ? true : undefined], who);
  }

  // 家族は、本人の記録も、ほかの家族の記録も動かせない（同じ id で書き直すのも断る）
  before = logs();
  for (const [who, id] of [["yuki", "g1"], ["yuki", "t2"], ["midori", "t1"], ["midori", "g1"]] as const) {
    assert.equal((await s.call(who, "PUT", `logs/${id}`, body)).status, 403, `${who} ${id}`);
    assert.equal((await s.call(who, "DELETE", `logs/${id}`)).status, 403, `${who} ${id}`);
    assert.equal((await s.call(who, "POST", "logs", { ...body, id })).status, 409, `${who} ${id}`);
  }
  assert.equal((await s.call("yuki", "PUT", "logs/none", body)).status, 404);
  // 写真の付いた記録も同じ
  for (const [who, id] of [["yuki", "g2"], ["midori", "g2"], ["midori", "g3"]] as const) for (const m of ["PUT", "DELETE"]) assert.equal((await s.call(who, m, `logs/${id}`, body)).status, 403);
  assert.equal(logs(), before);

  // 自分の分は直せる。本人は全部直せて、だれが書いたかは残る
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...body, content: "自分で直した", byName: "うそ" })).status, 200);
  assert.deepEqual([at("t1").content, at("t1").byName], ["自分で直した", "ゆき"]);
  assert.equal((await s.call("owner", "PUT", "logs/t1", { ...body, content: "本人が直した" })).status, 200);
  assert.deepEqual([at("t1").content, at("t1").by, at("t1").byName, at("t1").createdAt], ["本人が直した", "p-yuki", "ゆき", made]);
  // 直す：前からの、ここで知らない項目は残す。日付なし（学年だけ）にもできる
  assert.equal((await s.call("owner", "PUT", "logs/g1", { childId: "b", childIds: ["b"], nendo: 2025, tags: [], content: "直した" })).status, 200);
  assert.deepEqual(at("g1"), { id: "g1", childId: "b", date: "", nendo: 2025, content: "直した", tags: [], createdAt: 1, hidden: "SECRET-FIELD" });
  for (const bad of [{ content: " " }, { content: "あ".repeat(20_001) }, { content: 1 }, { childIds: [] }, { childIds: ["w"] }, { date: "2099-01-01" }, { date: "" }, { id: "a/b" }, { id: undefined }]) for (const who of ["owner", "yuki"]) assert.equal((await s.call(who, "POST", "logs", { ...body, id: "t9", ...bad })).status, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal(at("t9"), undefined);

  // 呼び名を変えたら、前の記録の名前も変わる。外したら、その時から読めも書けもしない。書いた記録は名前つきで残る
  const share = s.store.get(`users/${OWNER}/settings/growthShare`)!;
  share.value.people[0].name = "ゆきちゃん";
  assert.equal((await seen("owner", "t1")).byName, "ゆきちゃん");
  share.value.people[0].removedAt = 1;
  before = logs();
  for (const [m, path] of [["GET", "all"], ["POST", "logs"], ["PUT", "logs/t1"], ["DELETE", "logs/t1"]] as const) assert.equal((await s.call("yuki", m, path, { ...body, id: "t5" })).status, 403, `${m} ${path}`);
  assert.equal(logs(), before);
  assert.deepEqual([(await seen("owner", "t1")).content, (await seen("midori", "t1")).byName], ["本人が直した", "ゆきちゃん"]);
  // 本人は、家族の記録も消せる
  assert.equal((await s.call("owner", "DELETE", "logs/t1")).status, 200);
  assert.equal((await s.call("owner", "DELETE", "logs/t1")).status, 404);
  assert.equal(at("t1"), undefined);
});

test("＋から残す：写真だけ・文だけ・両方。だれが残したかが付いて、動かせるのは自分の分だけ（本人は全部）", async () => {
  const free = Object.fromEntries(["s4", "s5", "s6", "s7", "s8"].map((x) => [`users/${OWNER}/workSlots/${x}`, { at: 1 }]));
  const s = setup(free);
  for (const x of ["s4", "s5", "s6", "s7", "s8"]) s.files.set(x, Buffer.alloc(0));
  const at = (path: string): Data => s.store.get(`users/${OWNER}/${path}`)!;
  const kept = (): string => JSON.stringify([...s.store].filter(([k]) => /\/(growthLogs|works)\//.test(k)));
  const base = { childId: "b", childIds: ["b", "a"], date: "2026-12-30" };
  for (const [who, by] of [["owner", {}], ["yuki", { by: "p-yuki", byName: "ゆき" }]] as const) {
    const other = who === "owner" ? "yuki" : "midori";
    // 写真だけ：印は無くてもいいし、絵・工作・作文でなくてもいい
    const pic = [{ full: await s.send(who, JPEG()), small: await s.send(who, JPEG(), true), w: 4, h: 3 }];
    const photo = { id: `${who}-p`, ...base, marks: ["知らない"], note: "", photos: pic };
    // 文だけ
    const text = { id: `${who}-t`, ...base, tags: ["daily"], content: "けんかした", photos: [] };
    // 両方
    const both = { id: `${who}-b`, ...base, tags: ["event"], content: "発表会\n上手だった", photos: [{ full: await s.send(who, JPEG()), w: 8, h: 6 }] };
    // ほかの人が送った写真は、自分の記録に付けられない
    assert.equal((await s.call(other, "POST", "logs", { ...both, id: "steal" })).status, 404);
    for (const [path, body] of [["works", photo], ["logs", text], ["logs", both]] as const) {
      assert.equal((await s.call(who, "POST", path, { ...body, by: "p-midori", byName: "うそ" })).status, 200, `${who} ${body.id}`);
      assert.equal((await s.call(who, "POST", path, body)).status, 200); // 返事が届かず、もう一度
      assert.equal((await s.call(other, "POST", path, body)).status, 409);
    }
    const { photos: p1, createdAt: c1, ...w } = at(`works/${who}-p`);
    assert.deepEqual([w, p1.length, typeof c1], [{ id: `${who}-p`, childId: "a", childIds: ["a", "b"], date: "2026-12-30", kind: "art", marks: [], ...by }, 1, "number"]);
    const { photos: p2, createdAt: _2, ...b } = at(`growthLogs/${who}-b`);
    assert.deepEqual([b, p2.length, p2[0].w], [{ id: `${who}-b`, childId: "a", childIds: ["a", "b"], date: "2026-12-30", content: "発表会\n上手だった", tags: ["event"], ...by }, 1, 8]);
    assert.ok(!("photos" in at(`growthLogs/${who}-t`)));
    assert.equal([...s.store.keys()].filter((k) => k.startsWith("familyUploads/")).length, 0);

    // みんなに見えて、写真も読める。直せる印は、入れた本人にだけ
    for (const eye of ["owner", "yuki", "midori"]) {
      const v = (await s.call(eye, "GET", "all")).json;
      const [vp, vt, vb] = [v.works.find((x: Data) => x.id === `${who}-p`), v.logs.find((x: Data) => x.id === `${who}-t`), v.logs.find((x: Data) => x.id === `${who}-b`)];
      for (const x of [vp, vt, vb]) assert.deepEqual([x.byName, x.mine], [who === "owner" ? undefined : "ゆき", eye === who ? true : undefined], `${eye} ${x.id}`);
      assert.deepEqual(noKey(vb.photos), [{ ref: `log-${who}-b/0`, w: 8, h: 6 }]);
      assert.equal((await s.call(eye, "GET", `photo/log-${who}-b/0/l`)).status, 200);
    }

    // 送り直しが遅れて届いても、そのあとで直した文は戻らない
    assert.equal((await s.call(who, "PUT", `logs/${who}-b`, { ...base, tags: ["event"], content: "直した", photos: [], by: "うそ" })).status, 200);
    assert.equal((await s.call(who, "POST", "logs", both)).status, 200);
    assert.deepEqual([at(`growthLogs/${who}-b`).content, at(`growthLogs/${who}-b`).photos, at(`growthLogs/${who}-b`).by], ["直した", p2, "by" in by ? by.by : undefined]);
    // 写真があれば、文は空にできる。写真が無ければ、できない
    assert.equal((await s.call(who, "PUT", `logs/${who}-b`, { ...base, tags: [], content: "" })).status, 200);
    assert.equal((await s.call(who, "PUT", `logs/${who}-t`, { ...base, tags: [], content: "" })).status, 400);
    assert.equal((await s.call(who, "PUT", `works/${who}-p`, { ...base, marks: ["event", "art"], note: "あ".repeat(3000) })).status, 200);
    assert.deepEqual([at(`works/${who}-p`).marks, at(`works/${who}-p`).note.length, at(`works/${who}-p`).photos], [["art", "event"], 3000, p1]);
    assert.equal((await s.call(who, "PUT", `works/${who}-p`, { ...base, marks: [], note: "あ".repeat(20_001) })).status, 400);

    // ほかの家族・共有していない人・外した人は、どれも動かせない
    const before = kept();
    for (const no of [other, "midori", "stranger", "old", null]) for (const path of [`works/${who}-p`, `logs/${who}-t`, `logs/${who}-b`]) for (const m of ["PUT", "DELETE"]) assert.ok([401, 403].includes((await s.call(no, m, path, { ...base, marks: [], tags: [], content: "x", note: "x" })).status), `${no} ${m} ${path}`);
    for (const no of ["stranger", "old", null]) assert.ok([401, 403].includes((await s.call(no, "POST", "logs", { ...text, id: "zz" })).status));
    assert.equal(kept(), before);
  }
  // 本人は、家族が入れた写真だけの作品も直せて、だれが入れたかは残る。消せる
  assert.equal((await s.call("owner", "PUT", "works/yuki-p", { ...base, marks: ["craft"], note: "本人が直した" })).status, 200);
  assert.deepEqual([at("works/yuki-p").note, at("works/yuki-p").kind, at("works/yuki-p").by, at("works/yuki-p").byName], ["本人が直した", "craft", "p-yuki", "ゆき"]);
  // 外した人は、その時から残せない。前に残したものは、名前つきで残る
  s.store.get(`users/${OWNER}/settings/growthShare`)!.value.people[0].removedAt = 1;
  const before = kept();
  for (const [m, path] of [["POST", "logs"], ["POST", "works"], ["POST", "upload"], ["PUT", "works/yuki-p"], ["DELETE", "logs/yuki-b"]] as const) assert.equal((await s.call("yuki", m, path, { ...base, id: "late", tags: [], content: "x", photos: [], size: 5 })).status, 403);
  assert.equal(kept(), before);
  assert.equal((await s.call("owner", "GET", "all")).json.logs.find((x: Data) => x.id === "yuki-b").byName, "ゆき");
  for (const path of ["works/yuki-p", "logs/yuki-t", "logs/yuki-b"]) assert.equal((await s.call("owner", "DELETE", path)).status, 200);
});

test("送る列：前の版で控えた写真も、文だけ・写真つきの記録も、同じ姿で並ぶ", () => {
  const blob = {} as Blob;
  const photos = [{ full: blob, small: null, w: 4, h: 3 }];
  const work = { id: "j1", childId: "b", date: "2026-12-30", kind: "art" as const, createdAt: 5 };
  const log = { id: "j2", childId: "b", date: "2026-12-30", content: "発表会", tags: [], createdAt: 6 };
  const data = { me: { id: "p", name: "ゆき" }, children: [{ id: "b", name: "太郎" }], logs: [{ id: "old", childId: "b", date: "2026-12-01", content: "前から", tags: [], createdAt: 1 }], works: [], words: [], canAdd: true } as AllData;
  const jobs = [{ id: "j1", work, photos, createdAt: 5 }, { id: "j2", work: { ...work, id: "j2" }, log, photos, createdAt: 6 }, { id: "j3", work: { ...work, id: "j3" }, log: { ...log, id: "j3" }, photos: [], createdAt: 7 }, { id: "j4", work: { ...work, id: "j4" }, log: { ...log, id: "j4" }, photos: [], createdAt: 8, bad: "child" }] as unknown as Job[];
  const v = viewOf(data, jobs);
  assert.deepEqual([v.works.map((w) => w.id), v.logs.map((g) => g.id), [...v.sending]], [["j1"], ["old", "j2", "j3"], ["j1", "j2", "j3"]]);
  assert.deepEqual([v.logs[1].photos?.[0].ref, v.logs[2].photos], ["job:j2/0", undefined]);
  // サーバーに着いたら、控えの分は出さない（文の記録も）
  assert.deepEqual(viewOf({ ...data, logs: [...data.logs, log] }, jobs).logs.map((g) => g.id), ["old", "j2", "j3"]);
  // 送っている途中のものは、まだ直せない。本人は、家族の分も直せる
  const edit = (d: Partial<AllData>, id: string): boolean => { const x = viewOf({ ...data, logs: [{ ...log, id: "m", mine: true }, { ...log, id: "n", by: "family", byName: "みどり" }], ...d }, jobs); return mayEdit(x, logWork(x.logs.find((g) => g.id === id)!)); };
  assert.deepEqual([edit({}, "m"), edit({}, "n"), edit({}, "j2"), edit({ owner: true }, "n"), edit({ owner: true }, "j2")], [true, false, false, true, false]);
});

test("家族が書いた記録：MYME で読んで直しても、だれが書いたかは消えない", () => {
  const raw = { id: "t1", childId: "a", date: "2026-12-29", content: "けんか", tags: [], createdAt: 1, by: "p-yuki", byName: "ゆき" };
  const g = normalizeGrowthLog(raw);
  assert.deepEqual([g.by, g.byName], ["p-yuki", "ゆき"]);
  assert.deepEqual([normalizeGrowthLog(JSON.parse(JSON.stringify({ ...g, content: "直した" }))).byName, writtenBy(g), logWork(g).byName], ["ゆき", "ゆきが書いた", "ゆき"]);
  const own = normalizeGrowthLog({ ...raw, by: undefined, byName: "ゆき" });
  assert.ok(!("by" in own) && !("byName" in own) && writtenBy(own) === "");
});

test("残したあとの写真の足し引き：自分の分だけ。言わなかった写真は消えず、2回届いても1回だけ", async () => {
  const free = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`users/${OWNER}/workSlots/n${i}`, { at: 1 }]));
  const s = setup({
    ...free,
    [`users/${OWNER}/growthLogs/t1`]: { id: "t1", childId: "b", date: "2026-12-29", content: "文だけ", tags: ["daily"], createdAt: 5, by: "p-yuki", byName: "ゆき", hidden: "残す" },
    [`users/${OWNER}/works/w5`]: { id: "w5", childId: "b", date: "2026-12-29", kind: "art", photos: [{ ref: "DRIVEfull|DRIVEsmall", w: 4, h: 3 }], createdAt: 6, by: "p-yuki", byName: "ゆき" },
  });
  for (let i = 0; i < 9; i++) s.files.set(`n${i}`, Buffer.alloc(0));
  const at = (path: string): Data => s.store.get(`users/${OWNER}/${path}`)!;
  const keys = async (who: string, table: string, id: string): Promise<string[]> => ((await s.call(who, "GET", "all")).json[table].find((x: Data) => x.id === id).photos ?? []).map((p: Data) => p.k);
  const log = { childId: "b", childIds: ["b"], date: "2026-12-29", tags: ["daily"], content: "文だけ" };
  const one = async (who: string, w = 8): Promise<Data> => ({ full: await s.send(who, JPEG([seg(0xe1, EXIF)])), small: await s.send(who, JPEG(), true), w, h: 6 });

  // 文だけの記録に、写真を足す。元のファイルのまま届いて、ほかの項目はそのまま
  const a = await one("yuki");
  const r = await s.call("yuki", "PUT", "logs/t1", { ...log, content: "写真を足した", add: [a] });
  assert.equal(r.status, 200);
  assert.deepEqual([at("growthLogs/t1").content, at("growthLogs/t1").photos.length, at("growthLogs/t1").by, at("growthLogs/t1").createdAt, at("growthLogs/t1").hidden], ["写真を足した", 1, "p-yuki", 5, "残す"]);
  assert.deepEqual(r.json.keys, await keys("midori", "logs", "t1"));
  assert.deepEqual(s.files.get(at("growthLogs/t1").photos[0].ref.split("|")[0]), JPEG([seg(0xe1, EXIF)]));
  // 渡す時は、場所を外す
  const shown = await s.call("midori", "GET", "photo/log-t1/0/l", undefined, { k: r.json.keys[0] });
  assert.equal(shown.status, 200);
  assert.doesNotMatch(shown.bytes.toString("latin1"), /GPS-SECRET/);

  // 返事が届かず、そのあとで本人が直してから、もう一度同じものが届く：2枚にならず、直した文も戻らない
  assert.equal((await s.call("owner", "PUT", "logs/t1", { ...log, content: "本人が直した" })).status, 200);
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, content: "写真を足した", add: [a] })).status, 200);
  assert.deepEqual([at("growthLogs/t1").content, at("growthLogs/t1").photos.length], ["本人が直した", 1]);
  // もう使った写真は、ほかの記録には付けられない。ほかの人が送った写真も
  assert.equal((await s.call("yuki", "PUT", "works/w5", { ...log, marks: ["art"], add: [a] })).status, 400);
  assert.equal((await s.call("yuki", "POST", "logs", { ...log, id: "t9", photos: [a] })).status, 400);
  const b = await one("owner", 20);
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, add: [b] })).status, 404);

  // 本人が MYME などで足したばかりの写真を、知らない画面から直しても消えない（外すと言ったものだけが外れる）
  const [k1] = await keys("yuki", "logs", "t1");
  assert.equal((await s.call("owner", "PUT", "logs/t1", { ...log, add: [b] })).status, 200);
  assert.equal(at("growthLogs/t1").photos.length, 2);
  const c = await one("yuki", 30);
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, drop: [k1, "知らない印"], add: [c] })).status, 200);
  assert.deepEqual(at("growthLogs/t1").photos.map((p: Data) => p.w), [20, 30]);
  // 前の画面（足し引きを言わない）から直しても、写真はそのまま
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, photos: [] })).status, 200);
  assert.equal(at("growthLogs/t1").photos.length, 2);
  // 順番が変わったあとで、前の一覧から頼まれても、ほかの写真は渡さない
  assert.equal((await s.call("yuki", "GET", "photo/log-t1/0/s", undefined, { k: k1 })).status, 404);
  assert.equal((await s.call("yuki", "GET", "photo/log-t1/0/s")).status, 200);

  // 全部外す：文があれば文だけの記録に。文も空なら断る。作品は1枚は残す
  const both = await keys("yuki", "logs", "t1");
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, content: "", drop: both })).status, 400);
  assert.equal((await s.call("yuki", "PUT", "logs/t1", { ...log, drop: both })).status, 200);
  assert.ok(!("photos" in at("growthLogs/t1")));
  const wk = await keys("yuki", "works", "w5");
  assert.equal((await s.call("yuki", "PUT", "works/w5", { ...log, marks: ["art"], drop: wk })).status, 400);
  assert.equal(at("works/w5").photos.length, 1);

  // ほかの家族・共有していない人・外した人は、足すことも外すこともできない
  const before = JSON.stringify([...s.store].filter(([k]) => /\/(growthLogs|works)\//.test(k)));
  for (const who of ["midori", "stranger", "old", null]) for (const path of ["logs/t1", "works/w5", "logs/g1"]) assert.ok([401, 403].includes((await s.call(who, "PUT", path, { ...log, marks: [], drop: wk, add: [] })).status), `${who} ${path}`);
  assert.equal((await s.call("yuki", "PUT", "logs/g1", { ...log, drop: wk })).status, 403);
  assert.deepEqual((await s.call("yuki", "PUT", "logs/none", log)).json, { error: "gone" });
  s.store.get(`users/${OWNER}/settings/growthShare`)!.value.people[0].removedAt = 1;
  assert.deepEqual((await s.call("yuki", "PUT", "works/w5", { ...log, marks: [], drop: wk })).json, { error: "not-invited" });
  assert.equal(JSON.stringify([...s.store].filter(([k]) => /\/(growthLogs|works)\//.test(k))), before);
});

test("ひとことを消せるのは、書いた人と本人だけ", async () => {
  const s = setup();
  for (const [who, id] of [["yuki", "k1"], ["midori", "k2"], ["owner", "k3"]] as const) assert.equal((await s.call(who, "POST", "words", { id, workId: "w1", text: "x" })).status, 200);
  assert.equal((await s.call("yuki", "DELETE", "words/k2")).status, 403);
  assert.equal((await s.call("yuki", "DELETE", "words/k3")).status, 403);
  assert.equal((await s.call("yuki", "DELETE", "words/k1")).status, 200);
  assert.equal((await s.call("owner", "DELETE", "words/k2")).status, 200);
});

test("写真を足した直しは、送り終わるまで直したあとの姿で見せる。写真は順番ではなく印で見分ける", () => {
  const blob = {} as Blob;
  const raw = { id: "m", childId: "b", date: "2026-12-01", content: "前", tags: [], createdAt: 1, mine: true, photos: [{ ref: "log-m/0", k: "aaaaaaaaaaaa", w: 1, h: 1 }, { ref: "log-m/1", k: "bbbbbbbbbbbb", w: 2, h: 2 }] };
  const data = { me: { id: "p", name: "ゆき" }, children: [{ id: "b", name: "太郎" }], logs: [raw], works: [], words: [], canAdd: true } as AllData;
  const plain = viewOf(data, []).logs[0];
  assert.deepEqual(plain.photos?.map((p) => p.ref), ["log-m/0~aaaaaaaaaaaa", "log-m/1~bbbbbbbbbbbb"]);
  const { mine: _m, photos: _p, ...log } = raw;
  const job = { id: "j", work: { id: "m", childId: "b", date: "2026-12-01", kind: "art", createdAt: 1 }, log: { ...log, content: "直した" }, photos: [{ full: blob, small: null, w: 9, h: 9 }], createdAt: 5, edit: { id: "m", drop: ["aaaaaaaaaaaa"], kept: [plain.photos![1]] } } as unknown as Job;
  const v = viewOf(data, [job]);
  assert.deepEqual([v.logs.length, v.logs[0].content, v.logs[0].photos?.map((p) => p.ref), [...v.sending]], [1, "直した", ["log-m/1~bbbbbbbbbbbb", "job:j/0"], ["m"]]);
  // 送れない形だったら、元の姿に戻して見せる（足した写真は、上の知らせから直せる）
  assert.equal(viewOf(data, [{ ...job, bad: "photos" }]).logs[0].content, "前");
  // 直している間に消えた記録は、出さない
  assert.equal(viewOf({ ...data, logs: [] }, [job]).logs.length, 0);
});
