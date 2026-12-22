import { test } from "node:test";
import assert from "node:assert/strict";
import { hashText, needsIndex, chunkEntries, estimateIndexYen, indexEntries, indexLine, indexCoverage, askWithIndex, normalizeIndexItem } from "../src/domain/diaryIndex.ts";
import type { DiaryEntry } from "../src/domain/models.ts";

const entry = (id: string, date: string, text: string): DiaryEntry => ({ id, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 }) as DiaryEntry;

test("ハッシュと作り直しの判定", () => {
  const e = entry("a", "2026-01-01", "今日は公園に行って遊んだ");
  assert.equal(hashText("abc"), hashText(" abc "));
  assert.notEqual(hashText("abc"), hashText("abd"));
  assert.equal(needsIndex(e, {}), true);
  const idx = { a: { d: e.date, s: "公園", p: [], t: "楽しい", x: hashText(e.text) } };
  assert.equal(needsIndex(e, idx), false);
  assert.equal(needsIndex({ ...e, text: "今日は公園に行って遊んだ！" }, idx), true);
  assert.equal(needsIndex(entry("b", "2026-01-01", "短い"), {}), false);
});

test("区切りと費用の目安", () => {
  const list = Array.from({ length: 100 }, (_, i) => entry(`e${i}`, "2026-01-01", "あ".repeat(500)));
  const chunks = chunkEntries(list);
  assert.ok(chunks.every((c) => c.length <= 40));
  assert.equal(chunks.flat().length, 100);
  // 2,925件・約20万字なら数十円
  const real = Array.from({ length: 2925 }, (_, i) => entry(`r${i}`, "2026-01-01", "あ".repeat(67)));
  const y = estimateIndexYen(real).yen;
  assert.ok(y >= 30 && y <= 120, String(y));
});

test("要約を作る：知らない id は捨て、日付とハッシュはこちらで入れる", async () => {
  const pad = "。".repeat(70); // 短い日記は AI を呼ばないので、長めにする
  const es = [entry("a", "2026-01-01", "初めて自転車に乗れた日" + pad), entry("b", "2026-01-02", "雨で一日中家にいた日" + pad)];
  let opts: unknown;
  const ask = async (_p: unknown, o?: unknown): Promise<string> => {
    opts = o;
    return JSON.stringify({ items: [{ id: "a", s: "自転車に乗れた", p: ["子"], t: "うれしい", f: "初めて自転車", h: "やった" }, { id: "zz", s: "x" }] });
  };
  const idx = await indexEntries(ask, es, { liteOnly: true });
  assert.deepEqual(Object.keys(idx), ["a"]);
  assert.equal(idx.a.d, "2026-01-01");
  assert.equal(idx.a.x, hashText(es[0].text));
  assert.deepEqual(opts, { json: true, model: "lite", liteOnly: true });
  assert.match(indexLine(idx.a, "調子：いい"), /\[2026-01-01\] 自転車に乗れた｜人:子｜うれしい｜初:初めて自転車｜やった｜調子：いい/);
  assert.equal(indexCoverage(es, idx), 0.5);
  assert.equal(normalizeIndexItem({ d: "2026-01-01" }), null);
});

test("要約で日を選んでから本文で答える", async () => {
  const es = [entry("a", "2026-01-01", "初めて自転車に乗れた日"), entry("b", "2026-01-02", "雨で一日中家にいた日")];
  const idx = { a: { d: "2026-01-01", s: "自転車", p: [], t: "", f: "自転車", x: hashText(es[0].text) } };
  const calls: string[] = [];
  const ask = async (parts: Array<{ text: string } | { inline_data: unknown }>): Promise<string> => {
    const text = (parts[0] as { text: string }).text;
    calls.push(text);
    if (calls.length === 1) return JSON.stringify({ dates: ["2026-01-01", "1999-01-01"] });
    return JSON.stringify({ answer: "1月1日", dates: ["2026-01-01"] });
  };
  const r = await askWithIndex(ask, "初めて自転車に乗れたのは？", es, idx, "2026-12-20");
  assert.equal(r.answer, "1月1日");
  assert.deepEqual(r.dates, ["2026-01-01"]);
  assert.equal(r.searched, 1);
  assert.match(calls[0], /雨で一日中家にいた日/); // 要約のない日記も頭だけ並ぶ
  assert.match(calls[1], /初めて自転車に乗れた日/);
  assert.doesNotMatch(calls[1], /雨で一日中家にいた日/);
});

test("要約v2：短い日記は本文そのまま（AIを呼ばない）、長い日記の前の版は作り直す、言葉も残す", async () => {
  const { indexEntries, needsIndex, hashText, estimateIndexYen, indexLine } = await import("../src/domain/diaryIndex.ts");
  const short = { id: "s1", date: "2026-12-01", text: "雨。家でのんびり。", tags: [], source: "myme" as const, createdAt: 1, updatedAt: 1 };
  const long = { id: "l1", date: "2026-12-02", text: "あ".repeat(3000) + "最後に神田川公園へ行った", tags: [], source: "myme" as const, createdAt: 1, updatedAt: 1 };
  let sent = "";
  const idx = await indexEntries(async (parts) => {
    sent = (parts[0] as { text: string }).text;
    return JSON.stringify({ items: [{ id: "l1", s: "話題A。話題B。神田川公園へ行った", p: [], t: "", f: "", h: "", k: ["神田川公園"] }] });
  }, [short, long]);
  assert.equal(idx.s1.s, "雨。家でのんびり。");
  assert.ok(!sent.includes("s1"));
  assert.ok(sent.includes("神田川公園")); // 1500字で切らずに最後まで読む
  assert.deepEqual(idx.l1.k, ["神田川公園"]);
  assert.equal(idx.l1.v, 2);
  assert.ok(indexLine(idx.l1).includes("語:神田川公園"));
  // 前の版の要約（v なし）の長い日記は作り直す、短い日記はそのまま
  const old = { l1: { d: long.date, s: "40字", p: [], t: "", x: hashText(long.text) }, s1: { d: short.date, s: "x", p: [], t: "", x: hashText(short.text) } };
  assert.equal(needsIndex(long, old), true);
  assert.equal(needsIndex(short, old), false);
  assert.equal(estimateIndexYen([short]).yen, 0);
});
