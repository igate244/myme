// src/domain/shotDate.ts — 写真を撮った日と、中に入っている小さい絵を、写真のファイルの中（Exif）から読む
//
// 使うのは「撮った日時」と「小さい絵」（ブラウザで開けない HEIC を一覧に出すため）だけ。場所などは読まない。JPEG でも HEIC でも、中の "Exif" の印から後ろは同じ形なので、印を探して読む。
const TAG_EXIF = 0x8769;
const TAG_SHOT = 0x9003; // DateTimeOriginal
const TAG_CHANGED = 0x0132; // DateTime（撮った日時が無いときだけ）

const find = (b: Uint8Array): number => {
  for (let i = 0; i + 14 < b.length; i++) if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && b[i + 4] === 0 && b[i + 5] === 0) return i + 6;
  return -1;
};

/** 中に入っている小さい絵（JPEG）。無ければ null */
export const exifThumbOf = (bytes: Uint8Array): Uint8Array | null => {
  const base = find(bytes);
  if (base < 0) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const order = v.getUint16(base);
    if (order !== 0x4949 && order !== 0x4d4d) return null;
    const le = order === 0x4949;
    const first = v.getUint32(base + 4, le);
    const next = v.getUint32(base + first + 2 + v.getUint16(base + first, le) * 12, le);
    if (!next) return null;
    let at = 0;
    let len = 0;
    const n = v.getUint16(base + next, le);
    for (let i = 0; i < n; i++) {
      const row = base + next + 2 + i * 12;
      const tag = v.getUint16(row, le);
      if (tag === 0x0201) at = v.getUint32(row + 8, le);
      if (tag === 0x0202) len = v.getUint32(row + 8, le);
    }
    if (!at || !len || base + at + len > bytes.length || v.getUint16(base + at) !== 0xffd8) return null;
    return bytes.slice(base + at, base + at + len);
  } catch {
    return null;
  }
};

/** ファイルのはじめの部分から、撮った日（YYYY-MM-DD）。読めなければ null */
export const shotDateOf = (bytes: Uint8Array): string | null => {
  const base = find(bytes);
  if (base < 0) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const order = v.getUint16(base);
    if (order !== 0x4949 && order !== 0x4d4d) return null;
    const le = order === 0x4949;
    const rows = (at: number): Map<number, number> => {
      const out = new Map<number, number>();
      const n = v.getUint16(base + at, le);
      for (let i = 0; i < n; i++) out.set(v.getUint16(base + at + 2 + i * 12, le), v.getUint32(base + at + 2 + i * 12 + 8, le));
      return out;
    };
    const day = (at: number | undefined): string | null => {
      if (at === undefined) return null;
      const s = String.fromCharCode(...bytes.subarray(base + at, base + at + 10));
      const m = /^(\d{4}):(\d{2}):(\d{2})$/.exec(s);
      if (!m || Number(m[1]) < 1980 || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > 31) return null;
      return `${m[1]}-${m[2]}-${m[3]}`;
    };
    const top = rows(v.getUint32(base + 4, le));
    const sub = top.get(TAG_EXIF);
    return (sub === undefined ? null : day(rows(sub).get(TAG_SHOT))) ?? day(top.get(TAG_CHANGED));
  } catch {
    return null; // 途中で切れている・形がちがう
  }
};

/** 1904-01-01 から 1970-01-01 までの秒（動画の中の時計のはじまり） */
const MAC_EPOCH = 2_082_844_800;
/**
 * 動画（MP4・MOV）を撮った時刻。中の「mvhd」の箱にある。読めなければ null。場所などは読まない。
 * read(from, to) はファイルの from〜to（全部を読まなくてよいように）
 */
export const videoShotAt = async (read: (from: number, to: number) => Promise<Uint8Array>, size: number): Promise<number | null> => {
  const head = async (at: number): Promise<{ type: string; len: number; head: number } | null> => {
    const b = await read(at, Math.min(size, at + 16));
    if (b.length < 8) return null;
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const n = v.getUint32(0);
    return { type: String.fromCharCode(...b.subarray(4, 8)), len: n === 0 ? size - at : n === 1 && b.length >= 16 ? Number(v.getBigUint64(8)) : n, head: n === 1 ? 16 : 8 };
  };
  let at = 0;
  for (let i = 0; i < 60 && at + 8 <= size; i++) {
    const h = await head(at);
    if (!h || h.len < h.head) return null;
    if (h.type === "moov") {
      const m = await head(at + h.head); // mvhd は moov の1つ目
      if (!m || m.type !== "mvhd") return null;
      const b = await read(at + h.head + m.head, at + h.head + m.head + 12);
      if (b.length < 12) return null;
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const sec = (v.getUint8(0) === 1 ? Number(v.getBigUint64(4)) : v.getUint32(4)) - MAC_EPOCH;
      return sec > 315_532_800 ? sec * 1000 : null; // 1980年より前は、時計が入っていない
    }
    at += h.len;
  }
  return null;
};
