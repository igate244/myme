// 昔の日記から拾った話を成長に入れる（作りものの記録だけ）
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePastState, pastCounts, pastLogs, pastRows, readPastFile, type PastItem } from "../src/domain/pastGrowth.ts";
import { RecordStore } from "../src/store/recordStore.ts";
import type { GrowthLog } from "../src/domain/models.ts";

const KIDS = ["a", "b"];
const NONE = { put: [], done: false };
const file = (items: unknown[], kind = "mymePastGrowth"): string => JSON.stringify({ kind, v: 1, items });
const item = (o: Record<string, unknown> = {}): Record<string, unknown> => ({ id: "dg-2024-05-05-1", date: "2024-05-05", kids: ["a"], tags: ["skill"], group: "ready", title: "逆立ちができた", text: "3回目にぴたっと止まった", ...o });
const read = (...items: Record<string, unknown>[]): PastItem[] => readPastFile(file(items)) ?? assert.fail("読めない");

test("ちがうファイルは読まない。読めない1件だけ外す", () => {
  assert.equal(readPastFile("{"), null);
  assert.equal(readPastFile(file([], "ほか")), null);
  const got = read(item(), item(), item({ id: "x" }), item({ id: "dg-2", date: "昔" }), item({ id: "dg-3", title: " " }), item({ id: "dg-4", group: "？", text: "" }));
  assert.deepEqual(got.map((x) => [x.id, x.group, x.content]), [["dg-2024-05-05-1", "ready", "逆立ちができた\n3回目にぴたっと止まった"], ["dg-4", "maybe", "逆立ちができた"]]);
});

test("おすすめだけ、はじめから選んである。だれのか決まらないものは選べない", () => {
  const items = read(item(), item({ id: "dg-b", group: "maybe" }), item({ id: "dg-c", group: "ask", kids: [] }), item({ id: "dg-d", kids: ["いない子"] }));
  const on = (edits = {}): string[] => pastRows(items, edits, [], NONE, KIDS).filter((r) => r.on).map((r) => r.id);
  assert.deepEqual(on(), ["dg-2024-05-05-1"]);
  assert.deepEqual(on({ "dg-c": { on: true }, "dg-2024-05-05-1": { on: false } }), []);
  assert.deepEqual(on({ "dg-c": { on: true, kids: ["b"] }, "dg-b": { on: true } }), ["dg-2024-05-05-1", "dg-b", "dg-c"]);
  assert.deepEqual(on({ "dg-2024-05-05-1": { content: "  " } }), []);
});

test("近い日の似た記録があれば選ばない。入れたもの・前に入れて消したものは出さない", () => {
  const items = read(item(), item({ id: "dg-b", date: "2024-09-01", title: "はじめて泳いだ" }));
  const log = (id: string, date: string, content: string): GrowthLog => ({ id, childId: "a", date, content, tags: [], createdAt: 1 });
  const rows = pastRows(items, {}, [log("g1", "2024-05-06", "逆立ちができた！")], NONE, KIDS);
  assert.deepEqual(rows.map((r) => [r.on, r.kept]), [[false, true], [true, false]]);
  assert.deepEqual(pastRows(items, {}, [log("dg-2024-05-05-1", "2024-05-05", "直した文")], { put: ["dg-b"], done: false }, KIDS), []);
});

test("直した文・だれの・印で、成長の記録になる", () => {
  const rows = pastRows(read(item()), { "dg-2024-05-05-1": { content: "逆立ち\n", kids: ["a", "b"], tags: ["event"] } }, [], NONE, KIDS);
  assert.deepEqual(pastLogs(rows, 100), [{ id: "dg-2024-05-05-1", childId: "a", childIds: ["a", "b"], date: "2024-05-05", content: "逆立ち", tags: ["event"], createdAt: 100 }]);
  assert.equal(pastCounts(rows, [{ id: "a", name: "花子" }, { id: "b", name: "太郎" }, { id: "c", name: "桃" }]), "花子 1・太郎 1");
});

test("2回押しても二重に入らず、取り消すと入れた分だけ消える", async () => {
  const tables: Record<string, Map<string, any>> = { growthLogs: new Map([["g1", { id: "g1", childId: "a", date: "2024-01-01", content: "前からの記録", tags: [], createdAt: 1 }]]), settings: new Map() };
  const backend = {
    fetchAll: async (t: string) => new Map(tables[t]),
    writeAll: async (ops: Array<{ table: string; id: string; value: unknown }>) => ops.forEach((o) => (o.value === null ? tables[o.table].delete(o.id) : tables[o.table].set(o.id, o.value))),
  };
  const store = new RecordStore(backend as never);
  const logs = pastLogs(pastRows(read(item(), item({ id: "dg-b", title: "はじめて泳いだ" })), {}, [], NONE, KIDS), 100);
  assert.equal(await store.addPastGrowth(logs), 2);
  tables.growthLogs.get("dg-b").content = "あとで直した文";
  tables.growthLogs.delete("dg-2024-05-05-1");
  assert.equal(await store.addPastGrowth(logs), 0);
  assert.deepEqual([...tables.growthLogs.keys()], ["g1", "dg-b"]);
  assert.equal(tables.growthLogs.get("dg-b").content, "あとで直した文");
  await store.undoPastGrowth();
  assert.deepEqual([...tables.growthLogs.keys()], ["g1"]);
  assert.deepEqual(normalizePastState(tables.settings.get("pastGrowth").value), NONE);
  assert.equal(await store.addPastGrowth(logs), 2);
});

test("控えが読めない形でも、止まらない", () => {
  assert.deepEqual([null, 3, { put: "x", done: "はい" }, { put: ["a", 1, "a"], done: true }].map(normalizePastState), [NONE, NONE, NONE, { put: ["a"], done: true }]);
});
