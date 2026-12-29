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
