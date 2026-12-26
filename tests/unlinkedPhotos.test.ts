import test from "node:test";
import assert from "node:assert/strict";
import { driveIdsOf, unlinkedUploads } from "../src/domain/photos.ts";

const f = (id: string, name: string) => ({ id, name });

test("どの日記にもつながっていない写真・動画だけを、足した順に返す", () => {
  const files = [
    f("t2", "2026-12-24_200_小.jpg"), f("p2", "2026-12-24_200.jpg"),
    f("p1", "2026-12-24_100.jpg"), f("t1", "2026-12-24_100_小.jpg"),
    f("v", "2026-12-24_050.mp4"), f("lost", "2026-12-24_300.MOV"),
    f("only", "2026-12-24_400_小.jpg"), f("x", "10n_2026_12_24-1.jpg"), f("big", "2026-12-24_500.jpg"),
  ];
  const used = new Set(["v"]);
  assert.deepEqual(unlinkedUploads(files, (id) => used.has(id)), ["p1|t1", "p2|t2", "video:lost", "big"]);
});

test("上げ直しで同じ写真が2つあっても、片方がつながっていれば出さない", () => {
  const files = [f("old", "2026-12-24_100.jpg"), f("new", "2026-12-24_100.jpg"), f("t", "2026-12-24_100_小.jpg")];
  assert.deepEqual(unlinkedUploads(files, (id) => id === "new" || id === "t"), []);
});

test("写真1つに入っている id", () => {
  assert.deepEqual(driveIdsOf("a|b"), ["a", "b"]);
  assert.deepEqual(driveIdsOf("a"), ["a"]);
  assert.deepEqual(driveIdsOf("video:v"), ["v"]);
});
