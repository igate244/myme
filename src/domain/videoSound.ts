// src/domain/videoSound.ts — 動画の音が、スマホのブラウザで鳴る形か（2026-12-30 本人「動画に音がないよ」）
//
// ビデオカメラの動画に多いドルビーの音（AC-3）などは、絵は出ても音が鳴らない。目次（moov）だけを読んで見分ける。
// 中身の絵や音は読まない。読み方の分からない形は「鳴る」にしておく（今まで通り、その場で再生する）。

/** 目次がこれより大きいものは読まない */
const MAX_INDEX = 64 * 1024 * 1024;
const PLAYS = ["Opus", "fLaC", ".mp3"];
/** mp4a の中の、本当の種類（AAC と MP3） */
const AAC_MP3 = [0x40, 0x66, 0x67, 0x68, 0x69, 0x6b];

type Box = { type: string; body: number; end: number };
const name = (b: Uint8Array, at: number): string => String.fromCharCode(...b.subarray(at, at + 4));
const boxes = (b: Uint8Array, from: number, to: number): Box[] => {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    const n = v.getUint32(at);
    const head = n === 1 && at + 16 <= to ? 16 : 8;
    const len = n === 0 ? to - at : head === 16 ? Number(v.getBigUint64(at + 8)) : n;
    if (len < head || at + len > to) break;
    out.push({ type: name(b, at + 4), body: at + head, end: at + len });
    at += len;
  }
  return out;
};
const inside = (b: Uint8Array, box: Box | undefined, type: string): Box | undefined => (box ? boxes(b, box.body, box.end).find((x) => x.type === type) : undefined);

/** mp4a の中の種類。書いていなければ AAC とみなす */
const mp4aPlays = (b: Uint8Array, entry: Box): boolean => {
  for (let i = entry.body; i + 16 <= entry.end; i++) {
    if (name(b, i) !== "esds") continue;
    let at = i + 8; // 名前と版
    const skip = (tag: number): boolean => {
      if (b[at] !== tag) return false;
      at += 1;
      while (at < entry.end && b[at] & 0x80) at += 1;
      at += 1;
      return true;
    };
    if (!skip(3)) return true;
    at += 3;
    return !skip(4) || AAC_MP3.includes(b[at]);
  }
  return true;
};

/** 音が鳴る形か。音の無い動画は true。read(from, to) はファイルの from〜to */
export const soundPlays = async (read: (from: number, to: number) => Promise<Uint8Array>, size: number): Promise<boolean> => {
  let at = 0;
  for (let i = 0; i < 60 && at + 8 <= size; i++) {
    const h = await read(at, Math.min(size, at + 16));
    if (h.length < 8) return true;
    const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
    const n = v.getUint32(0);
    const len = n === 0 ? size - at : n === 1 && h.length >= 16 ? Number(v.getBigUint64(8)) : n;
    if (len < 8) return true;
    if (name(h, 4) === "moov") {
      if (len > MAX_INDEX) return true;
      const b = await read(at, at + len);
      const moov = boxes(b, 0, b.length)[0];
      const sounds = (moov ? boxes(b, moov.body, moov.end) : [])
        .filter((x) => x.type === "trak")
        .map((x) => inside(b, x, "mdia"))
        .filter((m) => {
          const hdlr = inside(b, m, "hdlr");
          return hdlr !== undefined && name(b, hdlr.body + 8) === "soun";
        })
        .flatMap((m) => {
          const stsd = inside(b, inside(b, inside(b, m, "minf"), "stbl"), "stsd");
          return stsd ? boxes(b, stsd.body + 8, stsd.end) : [];
        });
      return sounds.length === 0 || sounds.some((x) => PLAYS.includes(x.type) || (x.type === "mp4a" && mp4aPlays(b, x)));
    }
    at += len;
  }
  return true;
};
