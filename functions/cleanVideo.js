// functions/cleanVideo.js — 家族に渡す前に、動画の中に入っている撮った場所などを外す（ドライブの元のファイルはそのまま）
//
// スマホの動画（MP4・MOV）は「箱」が並んだ形で、撮った場所は絵や音とは別の箱や、絵・音ではない列に入っている。
// 再生にいる箱と、絵と音の中身だけを残し、ほかは全部 0 で塗る（知らない箱は残さない）。
// 大きさと位置は変えないので、途中からの再生もそのままできる。動画の全部を読まなくても、どこを残すかが決まる。
// 読み方の分からない形（webm・分割された mp4 など）は null を返す。呼ぶ側は渡さない。

const MB = 1024 * 1024;
/** 目次（moov）がこれより大きいものは読まない */
const MAX_INDEX = 64 * MB;
const MAX_BOXES = 200;

/** 中の箱を見て、残すものを選ぶ箱 */
const INSIDE = {
  moov: ["mvhd", "trak"],
  trak: ["tkhd", "tapt", "edts", "mdia"],
  mdia: ["mdhd", "hdlr", "minf"],
  minf: ["vmhd", "smhd", "hdlr", "dinf", "stbl"],
  stbl: ["stsd", "stts", "ctts", "cslg", "stss", "stps", "stsz", "stz2", "stsc", "stco", "co64", "sdtp", "sbgp", "sgpd"],
};

class Unknown extends Error {}
const no = (why) => {
  throw new Unknown(why);
};

/** b の from〜to に並んだ箱。{ type, at（頭）, body（中身のはじまり）, end } */
const boxesIn = (b, from, to) => {
  const out = [];
  let at = from;
  while (at + 8 <= to) {
    let size = b.readUInt32BE(at);
    let head = 8;
    if (size === 0) {
      // QuickTime の、終わりの印
      if (b.toString("latin1", at + 4, at + 8) === "\0\0\0\0") break;
      size = to - at;
    } else if (size === 1) {
      if (at + 16 > to) no("box");
      size = Number(b.readBigUInt64BE(at + 8));
      head = 16;
    }
    if (size < head || at + size > to) no("box");
    out.push({ type: b.toString("latin1", at + 4, at + 8), at, body: at + head, end: at + size });
    at += size;
  }
  return out;
};
const one = (boxes, type) => boxes.find((x) => x.type === type);

/** この列の、絵・音の中身が置いてある所 [はじまり, 終わり) の並び */
const samplesOf = (b, stbl) => {
  const kids = boxesIn(b, stbl.body, stbl.end);
  const need = (box, bytes) => {
    if (box.body + bytes > box.end) no("table");
  };
  const stsc = one(kids, "stsc") || no("stsc");
  const stsz = one(kids, "stsz");
  const stz2 = one(kids, "stz2");
  const stco = one(kids, "stco");
  const co64 = one(kids, "co64");
  let sizeOf;
  let count;
  if (stsz) {
    need(stsz, 12);
    const all = b.readUInt32BE(stsz.body + 4);
    count = b.readUInt32BE(stsz.body + 8);
    if (all === 0) need(stsz, 12 + count * 4);
    sizeOf = (i) => all || b.readUInt32BE(stsz.body + 12 + i * 4);
    // QuickTime の昔の音は「1つ＝1」と書いてあって、本当の大きさが分からない
    if (all === 1) no("raw-audio");
  } else if (stz2) {
    need(stz2, 12);
    const bits = b[stz2.body + 7];
    count = b.readUInt32BE(stz2.body + 8);
    if (![4, 8, 16].includes(bits)) no("stz2");
    need(stz2, 12 + Math.ceil((count * bits) / 8));
    sizeOf = (i) => (bits === 16 ? b.readUInt16BE(stz2.body + 12 + i * 2) : bits === 8 ? b[stz2.body + 12 + i] : (b[stz2.body + 12 + (i >> 1)] >> (i % 2 === 0 ? 4 : 0)) & 15);
  } else return no("stsz");
  const list = stco || co64 || no("stco");
  need(list, 8);
  const wide = stco ? 4 : 8;
  const chunks = b.readUInt32BE(list.body + 4);
  need(list, 8 + chunks * wide);
  need(stsc, 8);
  const runs = b.readUInt32BE(stsc.body + 4);
  need(stsc, 8 + runs * 12);
  const run = (i) => ({ first: b.readUInt32BE(stsc.body + 8 + i * 12), per: b.readUInt32BE(stsc.body + 12 + i * 12) });
  const out = [];
  let sample = 0;
  let r = 0;
  for (let c = 0; c < chunks && sample < count; c++) {
    while (r + 1 < runs && run(r + 1).first <= c + 1) r += 1;
    const at = stco ? b.readUInt32BE(list.body + 8 + c * 4) : Number(b.readBigUInt64BE(list.body + 8 + c * 8));
    let bytes = 0;
    for (let k = run(r).per; k > 0 && sample < count; k--) bytes += sizeOf(sample++);
    if (bytes > 0) out.push([at, at + bytes]);
  }
  return out;
};

const merge = (list) => {
  const out = [];
  for (const [a, z] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], z);
    else if (z > a) out.push([a, z]);
  }
  return out;
};

/**
 * どこを残すかを決める。read(from, to) は動画の from〜to を返す（to は含まない）。
 * 返り値：{ size, keep: [はじまり, 終わり, …], free: [箱の名前を free に書きかえる所, …] }。外し方が分からなければ null
 */
const planVideo = async (read, size) => {
  try {
    const top = [];
    let at = 0;
    while (at + 8 <= size) {
      if (top.length >= MAX_BOXES) no("boxes");
      const h = await read(at, Math.min(size, at + 16));
      if (h.length < 8) no("short");
      const type = h.toString("latin1", 4, 8);
      let len = h.readUInt32BE(0);
      let head = 8;
      if (len === 1) {
        if (h.length < 16) no("short");
        len = Number(h.readBigUInt64BE(8));
        head = 16;
      } else if (len === 0) len = size - at;
      // いちばん後ろに、箱ではないものが付いていることがある。そこから先は渡さない
      if (len < head || at + len > size || !/^[\x20-\x7e\xa9]{4}$/.test(type)) {
        if (!top.some((x) => x.type === "moov")) no("box");
        break;
      }
      top.push({ type, at, body: at + head, end: at + len });
      at += len;
    }
    if (!top[0] || top[0].type !== "ftyp" || top.some((x) => x.type === "moof")) no("shape");
    const moov = one(top, "moov") || no("moov");
    if (moov.end - moov.at > MAX_INDEX) no("big");
    const b = await read(moov.at, moov.end);
    if (b.length !== moov.end - moov.at) no("short");

    const keep = [[top[0].at, top[0].end]];
    const free = [];
    const samples = [];
    let pictures = 0;
    const off = moov.at;
    /** 箱の大きさの所だけ残して、名前を free に変える（中は 0 になる） */
    const drop = (x) => {
      keep.push([x.at + off, x.at + off + 4]);
      if (x.body - x.at === 16) keep.push([x.at + off + 8, x.at + off + 16]);
      free.push(x.at + off + 4);
    };
    const walk = (box, allowed) => {
      keep.push([box.at + off, box.body + off]);
      for (const x of boxesIn(b, box.body, box.end)) {
        if (!allowed.includes(x.type)) drop(x);
        else if (x.type === "trak") {
          const mdia = one(boxesIn(b, x.body, x.end), "mdia") || no("mdia");
          const inside = boxesIn(b, mdia.body, mdia.end);
          const hdlr = one(inside, "hdlr") || no("hdlr");
          const kind = b.toString("latin1", hdlr.body + 8, hdlr.body + 12);
          if (kind !== "vide" && kind !== "soun") {
            drop(x); // 場所・動きなどの列
            continue;
          }
          const stbl = one(boxesIn(b, (one(inside, "minf") || no("minf")).body, one(inside, "minf").end), "stbl") || no("stbl");
          samples.push(...samplesOf(b, stbl));
          if (kind === "vide") pictures += 1;
          walk(x, INSIDE.trak);
        } else if (x.type === "hdlr") {
          keep.push([x.at + off, Math.min(x.end, x.body + 24) + off]); // 後ろの名前（機種が入ることがある）は残さない
        } else if (INSIDE[x.type]) walk(x, INSIDE[x.type]);
        else keep.push([x.at + off, x.end + off]);
      }
    };
    walk({ at: 0, body: moov.body - off, end: b.length }, INSIDE.moov);
    if (pictures === 0) no("no-picture");

    // 絵と音の中身は、mdat の中にある分だけ
    const data = top.filter((x) => x.type === "mdat");
    for (const [a, z] of merge(samples)) {
      if (!data.some((d) => a >= d.body && z <= d.end)) no("outside");
      keep.push([a, z]);
    }
    for (const x of top) {
      if (x.type === "mdat") keep.push([x.at, x.body]);
      else if (x.type !== "ftyp" && x !== moov) {
        keep.push([x.at, x.at + 4]);
        if (x.body - x.at === 16) keep.push([x.at + 8, x.at + 16]);
        free.push(x.at + 4);
      }
    }
    return { size, keep: merge(keep).flat(), free: free.sort((x, y) => x - y) };
  } catch (e) {
    if (e instanceof Unknown || e instanceof RangeError) return null;
    throw e;
  }
};

/** 元の from からの中身を、残す所だけにする */
const cleanPart = (plan, bytes, from) => {
  const to = from + bytes.length;
  const out = Buffer.alloc(bytes.length);
  // 残す所は何千にもなるので、はじめの1つは半分ずつしぼって探す
  let lo = 0;
  let hi = plan.keep.length / 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (plan.keep[mid * 2 + 1] <= from) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo * 2; i < plan.keep.length && plan.keep[i] < to; i += 2) {
    const a = Math.max(from, plan.keep[i]);
    const z = Math.min(to, plan.keep[i + 1]);
    bytes.copy(out, a - from, a - from, z - from);
  }
  const FREE = Buffer.from("free", "latin1");
  for (const at of plan.free) for (let k = 0; k < 4; k++) if (at + k >= from && at + k < to) out[at + k - from] = FREE[k];
  return out;
};

/** 動画の頭か（家族から送られてきたものを確かめる） */
const isVideoHead = (b) => b.length >= 12 && b.toString("latin1", 4, 8) === "ftyp";

module.exports = { planVideo, cleanPart, isVideoHead };
