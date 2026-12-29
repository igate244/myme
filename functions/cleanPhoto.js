// functions/cleanPhoto.js — 家族に渡す前に、写真の中に入っている撮った場所・機種などを外す（ドライブの元のファイルはそのまま）
//
// 残すのは絵そのものと、色の決まり（ICC）・向きだけ。うしろに付いている動画（モーションフォト）なども切り落とす。
// 外し方の分からない形（HEIC など）は null を返す。呼ぶ側は小さい写真を代わりに渡す。

const u16 = (b, i) => (b[i] << 8) | b[i + 1];

/** Exif の向き（1〜8）。無ければ 1 */
const orientationOf = (seg) => {
  if (seg.length < 20 || seg.toString("latin1", 0, 6) !== "Exif\0\0") return 1;
  const t = seg.subarray(6);
  const le = t.toString("latin1", 0, 2) === "II";
  const r16 = (i) => (i + 2 <= t.length ? (le ? t.readUInt16LE(i) : t.readUInt16BE(i)) : 0);
  const r32 = (i) => (i + 4 <= t.length ? (le ? t.readUInt32LE(i) : t.readUInt32BE(i)) : 0);
  const at = r32(4);
  const n = Math.min(r16(at), 200);
  for (let i = 0; i < n; i++) {
    const row = at + 2 + i * 12;
    if (r16(row) === 0x0112) {
      const v = r16(row + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
};

/** 向きだけが入った Exif */
const exifWith = (o) => {
  const t = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t]);
  return Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
};

const cleanJpeg = (b) => {
  const out = [];
  let orientation = 1;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++; // つめもの
    const m = b[i + 1];
    if (m === 0xd9) {
      // 絵の終わり。ここから後ろ（動画など）は渡さない
      out.push(Buffer.from([0xff, 0xd9]));
      const head = [Buffer.from([0xff, 0xd8])];
      if (orientation !== 1) head.push(exifWith(orientation));
      return Buffer.concat([...head, ...out]);
    }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      out.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) return null;
    const len = u16(b, i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > b.length) return null;
    const seg = b.subarray(i + 4, end);
    if (m === 0xe1) orientation = orientation === 1 ? orientationOf(seg) : orientation;
    const app = (m >= 0xe0 && m <= 0xef) || m === 0xfe;
    const keep = !app || m === 0xe0 || m === 0xee || (m === 0xe2 && seg.toString("latin1", 0, 11) === "ICC_PROFILE");
    // JFXX には小さい絵が入ることがある
    if (keep && !(m === 0xe0 && seg.toString("latin1", 0, 4) === "JFXX")) out.push(b.subarray(i, end));
    i = end;
    if (m === 0xda) {
      // 絵の本体。次の印まで
      const from = i;
      while (i < b.length - 1 && !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
      if (i >= b.length - 1) return null; // 途中で切れている
      out.push(b.subarray(from, i));
    }
  }
  return null;
};

const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs"]);
const cleanPng = (b) => {
  const out = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = b.readUInt32BE(i);
    const type = b.toString("latin1", i + 4, i + 8);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (PNG_KEEP.has(type)) out.push(b.subarray(i, end));
    if (type === "IEND") return Buffer.concat(out);
    i = end;
  }
  return null;
};

const WEBP_KEEP = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ICCP", "ANIM", "ANMF"]);
const cleanWebp = (b) => {
  const total = Math.min(b.length, 8 + b.readUInt32LE(4));
  const out = [];
  let i = 12;
  while (i + 8 <= total) {
    const type = b.toString("latin1", i, i + 4);
    const len = b.readUInt32LE(i + 4);
    const end = i + 8 + len + (len & 1);
    if (i + 8 + len > total) return null;
    if (WEBP_KEEP.has(type)) {
      const part = Buffer.from(b.subarray(i, Math.min(end, total)));
      if (type === "VP8X") part[8] &= ~0x0c; // 「Exif・XMP がある」の印も消す
      out.push(part);
    }
    i = end;
  }
  const body = Buffer.concat(out);
  if (body.length === 0) return null;
  const head = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
};

const kindOf = (b) => {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.toString("latin1", 0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("latin1", 4, 8) === "ftyp" && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|avif|avis)$/.test(b.toString("latin1", 8, 12))) return "image/heic";
  return null;
};

/** 外した写真と種類。外せない形・こわれた写真は null */
const cleanPhoto = (b) => {
  const type = kindOf(b);
  try {
    const bytes = type === "image/jpeg" ? cleanJpeg(b) : type === "image/png" ? cleanPng(b) : type === "image/webp" ? cleanWebp(b) : null;
    return bytes ? { bytes, type } : null;
  } catch {
    return null;
  }
};

module.exports = { cleanPhoto, kindOf };
