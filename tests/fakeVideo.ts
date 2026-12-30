// 確かめ用の、作りものの動画（MP4 の箱だけ。絵は出ない）。撮った場所のつもりの文字「SECRET-…」を、いろいろな所に入れておく
const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const u64 = (n: number): Buffer => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; };
const box = (type: string, ...body: Buffer[]): Buffer => { const c = Buffer.concat(body); return Buffer.concat([u32(c.length + 8), Buffer.from(type, "latin1"), c]); };
const text = (s: string): Buffer => Buffer.from(s, "latin1");

export interface FakeVideo { moovFirst?: boolean; wide?: boolean; co64?: boolean; fragment?: boolean; outside?: boolean; shotAt?: number | null }

export const fakeVideo = (o: FakeVideo): { file: Buffer; /** 絵と音の中身の場所 */ media: Array<[number, number]> } => {
  // 絵3つ・音2つ・場所の列1つを、まぜて並べる
  const v = [text("picture-1-"), text("picture-two"), text("pic3")];
  const a = [text("sound-1"), text("snd2")];
  const g = [text("SECRET-GPS+35.6586+139.7454/")];
  const order = [v[0], a[0], g[0], v[1], v[2], a[1]];
  const ftyp = box("ftyp", text("qt  "), u32(0), text("qt  "));
  const data = Buffer.concat([text("SECRET-GAP"), ...order]);
  const mdatHead = o.wide ? 16 : 8;
  const mdat = o.wide ? Buffer.concat([u32(1), text("mdat"), u64(data.length + 16), data]) : box("mdat", data);
  const trak = (kind: string, sizes: number[], chunks: Array<[number, number]>): Buffer => {
    // chunks：[置いてある所, 入っている数]
    const stsc = chunks.map(([, n], i) => Buffer.concat([u32(i + 1), u32(n), u32(1)]));
    const stbl = box("stbl", box("stsd", u32(0), u32(1), box(kind === "vide" ? "avc1" : kind === "soun" ? "mp4a" : "mebx", Buffer.alloc(16))), box("stts", u32(0), u32(1), u32(sizes.length), u32(1)), box("stsc", u32(0), u32(chunks.length), ...stsc), box("stsz", u32(0), u32(0), u32(sizes.length), ...sizes.map(u32)), o.co64 ? box("co64", u32(0), u32(chunks.length), ...chunks.map(([at]) => u64(at))) : box("stco", u32(0), u32(chunks.length), ...chunks.map(([at]) => u32(at))), box("saio", text("SECRET-saio")));
    return box("trak", box("tkhd", Buffer.alloc(84)), box("udta", text("SECRET-track")), box("mdia", box("mdhd", Buffer.alloc(24)), box("hdlr", u32(0), text("mhlr"), text(kind), Buffer.alloc(12), text("SECRET-phone\0")), box("minf", box(kind === "vide" ? "vmhd" : "smhd", Buffer.alloc(8)), stbl)));
  };
  const shot = o.shotAt === null ? 0 : (o.shotAt ?? 0) / 1000 + 2_082_844_800;
  const moovAt = (base: number): Buffer => {
    const at = (b: Buffer): number => { let p = base + mdatHead + 10; for (const x of order) { if (x === b) return p; p += x.length; } throw new Error("無い"); };
    const far = o.outside ? 1_000_000 : 0;
    return box("moov", box("mvhd", u32(0), u32(shot), Buffer.alloc(92)), box("meta", text("SECRET-GPS-moov")), trak("vide", v.map((x) => x.length), [[at(v[0]) + far, 1], [at(v[1]), 2]]), trak("soun", a.map((x) => x.length), [[at(a[0]), 1], [at(a[1]), 1]]), trak("meta", g.map((x) => x.length), [[at(g[0]), 1]]), box("udta", box("\xa9xyz", text("SECRET-GPS"))));
  };
  const size = moovAt(0).length;
  const base = ftyp.length + (o.moovFirst ? size : 0);
  const moov = moovAt(base);
  const tail = [box("uuid", text("SECRET-uuid")), box("free", text("SECRET-free")), ...(o.fragment ? [box("moof", Buffer.alloc(8))] : []), text("SECRET-tail")];
  const file = Buffer.concat([ftyp, ...(o.moovFirst ? [moov, mdat] : [mdat, moov]), ...tail]);
  const media: Array<[number, number]> = [];
  let p = base + mdatHead + 10;
  for (const x of order) { if (x !== g[0]) media.push([p, p + x.length]); p += x.length; }
  return { file, media };
};
