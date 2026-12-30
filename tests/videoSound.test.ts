// 動画の音がブラウザで鳴る形かを見分ける（domain/videoSound.ts）と、ドライブの動画の見る許しの計算
import { test } from "node:test";
import assert from "node:assert/strict";
import { opensInDrive, normalizePhotos } from "../src/domain/growth.ts";
import { normalizeVideoLook } from "../src/domain/growthShare.ts";
import { soundPlays } from "../src/domain/videoSound.ts";
import { fakeVideo } from "./fakeVideo.ts";

const reader = (b: Buffer) => async (a: number, z: number) => new Uint8Array(b.subarray(a, z));
const plays = (b: Buffer): Promise<boolean> => soundPlays(reader(b), b.length);
/** 音の種類の名前を書きかえる */
const as = (b: Buffer, type: string): Buffer => {
  const out = Buffer.from(b);
  const at = out.indexOf("mp4a", 0, "latin1");
  assert.ok(at > 0);
  out.write(type, at, 4, "latin1");
  return out;
};

test("AAC は鳴る。ドルビー・PCM・昔の携帯の音は鳴らない", async () => {
  for (const o of [{}, { moovFirst: true }, { wide: true }]) {
    const { file } = fakeVideo(o);
    assert.equal(await plays(file), true);
    for (const t of ["ac-3", "ec-3", "sowt", "twos", "lpcm", "samr"]) assert.equal(await plays(as(file, t)), false, t);
    assert.equal(await plays(as(file, "Opus")), true);
  }
});

test("mp4a と書いてあっても、中身がドルビーなら鳴らない", async () => {
  const { file } = fakeVideo({});
  const at = file.indexOf("mp4a", 0, "latin1") + 4;
  // 16バイトの中身を esds に見立てる：名前4・版4・(3 長さ ES_ID 旗)5・(4 長さ 種類)3
  const put = (oti: number): Buffer => {
    const b = Buffer.from(file);
    Buffer.concat([Buffer.from("esds", "latin1"), Buffer.alloc(4), Buffer.from([3, 9, 0, 0, 0, 4, 1, oti])]).copy(b, at);
    return b;
  };
  assert.equal(await plays(put(0x40)), true);
  assert.equal(await plays(put(0x6b)), true);
  assert.equal(await plays(put(0xa5)), false);
});

test("読み方の分からないもの・音の無いものは、今まで通りその場で再生する", async () => {
  const { file } = fakeVideo({});
  for (const b of [Buffer.alloc(0), Buffer.from("これは動画ではない".repeat(9)), file.subarray(0, file.length >> 1)]) assert.equal(await plays(b), true);
  // どこがこわれていても、止まらずに終わる
  for (let i = 0; i < file.length; i += 5) {
    const b = Buffer.from(file);
    b[i] ^= 0xff;
    assert.equal(typeof (await plays(b).catch(() => true)), "boolean");
  }
});

test("ドライブで開くのは、ドライブから付けた動画と、音の鳴らない動画だけ", () => {
  const p = (x: object) => normalizePhotos([{ ref: "a|b", w: 4, h: 3, ...x }])[0];
  assert.equal(opensInDrive(p({ type: "video/mp4" })), false);
  assert.equal(opensInDrive(p({ type: "video/mp4", linked: true })), true);
  assert.equal(opensInDrive(p({ type: "video/mp4", mute: true })), true);
  assert.equal(opensInDrive(p({ type: "video/mp4", drive: "" })), true);
  assert.equal(opensInDrive(p({ type: "image/heic", mute: true })), false);
  assert.equal(opensInDrive(undefined), false);
  assert.deepEqual(normalizeVideoLook({ id: "x", people: { a: "p1", b: 3, c: "" }, shut: 1 }), { people: { a: "p1" } });
});
