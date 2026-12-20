import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSelfBook, emptySelfBook, sampleDiary, readSelf, compareSelf, themeText } from "../src/domain/selfBook.ts";
import type { DiaryEntry } from "../src/domain/models.ts";

const entry = (date: string, text: string): DiaryEntry => ({ id: date, date, text, tags: [], source: "myme", createdAt: 0, updatedAt: 0 }) as DiaryEntry;

test("normalize：空なら最初のテーマ、壊れた行は捨てる", () => {
  assert.equal(normalizeSelfBook(null).themes.length, emptySelfBook().themes.length);
  const b = normalizeSelfBook({ themes: [{ id: "music", label: "音楽", mine: " ロック " }, { label: "x" }], traits: [{ title: "a" }] });
  assert.deepEqual(b.themes.map((t) => t.id), ["music"]);
  assert.equal(b.themes[0].mine, "ロック");
  assert.equal(b.traits.length, 0);
});

test("sampleDiary：新しい方から半分、残りは満遍なく、古い順で返す", () => {
  const list = Array.from({ length: 100 }, (_, i) => entry(`2020-01-${String((i % 28) + 1).padStart(2, "0")}`.replace("2020", String(2000 + i)), "あ".repeat(100)));
  const out = sampleDiary(list, 2000);
  assert.ok(out.length >= 15 && out.length <= 22);
  assert.equal(out[out.length - 1].date.slice(0, 4), "2099");
  assert.ok(out[0].date.slice(0, 4) < "2050");
  assert.ok(out.every((e, i) => i === 0 || out[i - 1].date <= e.date));
});

test("readSelf：テーマと特徴を入れる、知らない日付は消す", async () => {
  const entries = [entry("2026-01-01", "ライブに行った。最高だった。"), entry("2026-02-01", "ラーメン屋めぐりをした日。")];
  const ask = async (): Promise<string> =>
    JSON.stringify({
      summary: "動いて確かめる人",
      themes: [{ id: "music", text: "ライブ派", examples: ["A", "B", "C", "D"] }],
      traits: [{ title: "行動派", text: "まず行く", dates: ["2026-01-01", "1999-01-01"] }],
    });
  const b = await readSelf(ask, entries, emptySelfBook(), "2026-12-20");
  assert.equal(b.aiSummary, "動いて確かめる人");
  assert.equal(b.themes.find((t) => t.id === "music")?.ai, "ライブ派");
  assert.equal(b.themes.find((t) => t.id === "music")?.aiExamples?.length, 3);
  assert.deepEqual(b.traits[0].dates, ["2026-01-01"]);
  assert.equal(b.aiRange?.count, 2);
});

test("compareSelf：両方あるテーマだけ比べる。日記は送らない", async () => {
  const book = emptySelfBook();
  book.themes[0].mine = "静かな曲";
  book.themes[0].ai = "ライブで盛り上がる";
  let sent = "";
  const ask = async (parts: Array<{ text: string } | { inline_data: unknown }>): Promise<string> => {
    sent = (parts[0] as { text: string }).text;
    return JSON.stringify({ themes: [{ id: book.themes[0].id, gap: "外では盛り上がる" }], comment: "おもしろい" });
  };
  const b = await compareSelf(ask, book, "2026-12-20");
  assert.equal(b.themes[0].gap, "外では盛り上がる");
  assert.equal(b.gapComment, "おもしろい");
  assert.ok(!sent.includes("食べもの（"));
  await assert.rejects(compareSelf(ask, emptySelfBook(), "2026-12-20"));
  assert.deepEqual(themeText({ id: "x", label: "x", icon: "", ai: "下書き" }), { text: "下書き", draft: true });
});
