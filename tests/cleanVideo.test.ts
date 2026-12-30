// 家族に渡す動画から、撮った場所などが外れて、絵と音はそのまま残るか（functions/cleanVideo.js）
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { videoShotAt } from "../src/domain/shotDate.ts";
import { cutPart } from "../src/utils/videoStream.ts";
import { fakeVideo } from "./fakeVideo.ts";

const require = createRequire(import.meta.url);
const { planVideo, cleanPart, isVideoHead } = require("../functions/cleanVideo.js");

const clean = async (b: Buffer, part = b.length): Promise<Buffer | null> => {
  const plan = await planVideo(async (a: number, z: number) => b.subarray(a, z), b.length);
  if (!plan) return null;
  const out: Buffer[] = [];
  for (let at = 0; at < b.length; at += part) out.push(cleanPart(plan, b.subarray(at, Math.min(b.length, at + part)), at));
  return Buffer.concat(out);
};

test("場所・機種・絵と音ではない列・後ろの付け足しは消えて、絵と音と大きさはそのまま", async () => {
  for (const o of [{}, { moovFirst: true }, { wide: true }, { co64: true }]) {
    const { file, media } = fakeVideo(o);
    assert.match(file.toString("latin1"), /SECRET-GPS/);
    const out = (await clean(file))!;
    assert.equal(out.length, file.length);
    assert.doesNotMatch(out.toString("latin1"), /SECRET|xyz|mebx/);
    for (const [a, z] of media) assert.ok(out.subarray(a, z).equals(file.subarray(a, z)), "絵か音が変わった");
    // どこで区切って渡しても同じ
    for (const part of [1, 7, 64, 1000]) assert.ok((await clean(file, part))!.equals(out));
  }
});

test("形の分からないもの・こわれたものは渡さない", async () => {
  const { file } = fakeVideo({});
  assert.equal(await clean(Buffer.from("これは動画ではない".repeat(20))), null);
  assert.equal(await clean(Buffer.alloc(0)), null);
  assert.equal(await clean(file.subarray(0, file.length >> 1)), null);
  assert.equal(await clean(fakeVideo({ fragment: true }).file), null);
  assert.equal(await clean(fakeVideo({ outside: true }).file), null); // 中身の場所が mdat の外を指している
  // どこか1か所がこわれていても、止まらずに終わる
  for (let i = 0; i < file.length; i += 3) {
    const b = Buffer.from(file);
    b[i] ^= 0xff;
    const out = await clean(b);
    if (out) assert.doesNotMatch(out.toString("latin1"), /SECRET-GPS/, `${i}`);
  }
  assert.equal(isVideoHead(file), true);
  assert.equal(isVideoHead(Buffer.from("<html>aaaaaaaaaaa")), false);
});

test("撮った時刻を読む。時計の入っていない動画・写真は null", async () => {
  const read = (b: Buffer) => async (a: number, z: number) => new Uint8Array(b.subarray(a, z));
  const at = Date.UTC(2026, 11, 20, 5, 30);
  for (const o of [{}, { moovFirst: true }, { wide: true }]) {
    const { file } = fakeVideo({ ...o, shotAt: at });
    assert.equal(await videoShotAt(read(file), file.length), at);
  }
  const none = fakeVideo({ shotAt: null }).file;
  assert.equal(await videoShotAt(read(none), none.length), null);
  assert.equal(await videoShotAt(read(Buffer.from("abc")), 3), null);
});

test("動画は少しずつ：はじめは小さく、終わりは大きさまで、頼まれた終わりは越えない", () => {
  const M = 1024 * 1024;
  const f = { size: 10 * M, part: 4 * M };
  assert.equal(cutPart(f, 0, null), M);
  assert.equal(cutPart(f, 0, 2), 2);
  assert.equal(cutPart(f, M, null), 5 * M);
  assert.equal(cutPart(f, 9 * M, null), 10 * M);
  assert.equal(cutPart({ size: 100, part: 4 * M }, 0, 5000), 100);
});
