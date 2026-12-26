import test from "node:test";
import assert from "node:assert/strict";
import { adoptNewDraft, clearDraft, draftLeft, readDraft, settleDraft, writeDraft, type Draft } from "../src/domain/diaryDraft.ts";

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size;
  },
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

const day = "2026-12-24";
const saved = (text: string, photos: string[], updatedAt: number) => ({ id: "a", date: day, text, tags: [], photos, source: "myme" as const, createdAt: 1, updatedAt });

test("下書きのあとに保存された日記は、今の文を残して、下書きにだけある写真を足す", () => {
  const real: Record<string, string> = { "pending:v": "video:V", "pending:p": "F|f" };
  const resolve = (r: string): string => real[r] ?? r;
  const e = saved("朝の文と、あとで書いた文", ["video:V"], 200);
  const d = { ...draft(day, "朝の文"), photos: ["pending:v", "pending:p"], at: 100 };
  const s = settleDraft(d, e, resolve);
  assert.equal(s?.text, e.text);
  assert.deepEqual(s?.photos, ["video:V", "F|f"]);
  mem.clear();
  writeDraft(e, day, d);
  assert.deepEqual(draftLeft(e, resolve), { photos: ["F|f"], text: false });
  // 写真が入ったら、もう知らせない
  assert.equal(draftLeft({ ...e, photos: ["video:V", "F|f"] }, resolve), null);
});

test("文が両方で違うときは、どちらも消さない。下書きのほうが新しければそのまま", () => {
  const d = { ...draft(day, "下書きの文"), at: 100 };
  assert.equal(settleDraft(d, saved("保存した文", [], 200))?.text, "保存した文\n\n下書きの文");
  assert.equal(settleDraft(d, saved("保存した文", [], 50))?.text, "下書きの文");
});

test("日記があるのに残っている「新しい日記」の下書きは、その日記の下書きに移す", () => {
  mem.clear();
  writeDraft(null, day, { ...draft(day, ""), photos: ["pending:p"] });
  const e = saved("本文", ["F0"], 1);
  assert.equal(adoptNewDraft(e), true);
  assert.equal(readDraft(null, day), null);
  assert.deepEqual(draftLeft(e), { photos: ["pending:p"], text: false });
  assert.equal(readDraft(e, day)?.text, "本文");
  assert.equal(adoptNewDraft(e), false);
});
