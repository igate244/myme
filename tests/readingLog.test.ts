import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReadingBackup, finishedByDate, topRated, readingHint, normalizeReadBook, ReadingImportError } from "../src/domain/readingLog.ts";

const backup = {
  format: "reading-log-backup",
  formatVersion: 1,
  tables: {
    books: [
      { id: "b1", title: "本A", format: "audible", status: "finished", totalScore: 90, isDeleted: 0, subScores: {} },
      { id: "b2", title: "漫画B", kind: "comic", status: "finished", totalScore: 70, isDeleted: 0, subScores: {} },
      { id: "b3", title: "消した本", status: "finished", isDeleted: 1, subScores: {} },
      { id: "b4", title: "積読", status: "unread", isDeleted: 0, subScores: {} },
    ],
    authors: [{ id: "a1", name: "作者X" }, { id: "a2", name: "訳者Y" }],
    bookAuthors: [
      { id: "x", bookId: "b1", authorId: "a1", role: "author", order: 0 },
      { id: "y", bookId: "b1", authorId: "a2", role: "translator", order: 1 },
    ],
    readingSessions: [
      { id: "s1", bookId: "b1", round: 1, endDate: "2026-03-01" },
      { id: "s2", bookId: "b2", round: 1, endDate: "2026-03-01", volumes: 5 },
      { id: "s3", bookId: "b1", round: 2, endDate: "2026-05-01" },
    ],
    notes: [{ id: "n1", bookId: "b1", body: "よかった", createdAt: 1 }],
    quotes: [{ id: "q1", bookId: "b1", body: "名言" }],
    tags: [{ id: "t1", name: "哲学" }],
    bookTags: [{ id: "bt", bookId: "b1", tagId: "t1" }],
    scoreAxes: [],
    settings: [],
  },
};

test("読書記録のバックアップを読む（読み終えたものだけ、消したものは入れない）", () => {
  const books = parseReadingBackup(JSON.stringify(backup));
  assert.deepEqual(books.map((b) => b.id), ["b1", "b2"]);
  const a = books[0];
  assert.deepEqual(a.authors, ["作者X"]);
  assert.equal(a.format, "Audible");
  assert.deepEqual(a.finishes.map((f) => f.date), ["2026-03-01", "2026-05-01"]);
  assert.deepEqual(a.tags, ["哲学"]);
  assert.equal(a.note, "よかった");
  assert.deepEqual(books[1].finishes, [{ date: "2026-03-01", volumes: 5 }]);
  assert.throws(() => parseReadingBackup("{}"), ReadingImportError);
  assert.throws(() => parseReadingBackup("not json"), ReadingImportError);
});

test("日付ごと・評価順・AI向けの要約", () => {
  const books = parseReadingBackup(JSON.stringify(backup));
  assert.equal(finishedByDate(books)["2026-03-01"], "『本A』、『漫画B』5巻");
  assert.deepEqual(topRated(books, "book").map((b) => b.title), ["本A"]);
  assert.match(readingHint(books), /よく読む著者：作者X（1）/);
  assert.equal(readingHint([]), "");
  assert.deepEqual(normalizeReadBook(JSON.parse(JSON.stringify(books[0]))), books[0]);
});
