import test from "node:test";
import assert from "node:assert/strict";
import { clearDraft, readDraft, writeDraft, type Draft } from "../src/domain/diaryDraft.ts";

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};
const draft = (date: string, text: string): Draft => ({ date, text, tags: [], place: "", photos: [], at: 1 });

test("新しい日記の下書きは日付ごと。別の日には出ない", () => {
  mem.clear();
  writeDraft(null, "2026-12-24", draft("2026-12-24", "書きかけ"));
  assert.equal(readDraft(null, "2026-12-24")?.text, "書きかけ");
  assert.equal(readDraft(null, "2026-12-25"), null);
  clearDraft(null, "2026-12-24");
  assert.equal(mem.size, 0);
});

test("前の版の下書き（日付なしの1つ）は、その日付の日に出て、消せる", () => {
  mem.clear();
  mem.set("myme.diaryDraft:new", JSON.stringify(draft("2026-12-20", "前の版")));
  assert.equal(readDraft(null, "2026-12-25"), null);
  assert.equal(readDraft(null, "2026-12-20")?.text, "前の版");
  clearDraft(null, "2026-12-25");
  assert.equal(mem.size, 1);
  clearDraft(null, "2026-12-20");
  assert.equal(mem.size, 0);
});

test("書いてある日記と同じ中身・空・壊れた下書きは無いものとして扱う", () => {
  mem.clear();
  const entry = { id: "a", date: "2026-12-24", text: "本文", tags: [], source: "myme" as const, createdAt: 1, updatedAt: 1 };
  writeDraft(entry, entry.date, draft(entry.date, "本文"));
  assert.equal(readDraft(entry, entry.date), null);
  writeDraft(entry, entry.date, draft(entry.date, "直した"));
  assert.equal(readDraft(entry, entry.date)?.text, "直した");
  writeDraft(null, "2026-12-24", draft("2026-12-24", " "));
  assert.equal(readDraft(null, "2026-12-24"), null);
  mem.set("myme.diaryDraft:a", "{こわれた");
  assert.equal(readDraft(entry, entry.date), null);
});
