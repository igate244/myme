// 本人がドライブのリンクで付けた動画の、音の「形」だけを見る。目次（moov）だけ読み、名前・id・日付・中身は出さない。何も書かない。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('./functions/index.js', import.meta.url));
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.applicationDefault() });
const { GoogleAuth } = require('google-auth-library');
const { planVideo, cleanPart } = require('./functions/cleanVideo.js');
const OWNER = /const OWNER = "([^"]+)"/.exec(readFileSync('functions/index.js', 'utf8'))[1];
const db = admin.firestore();
const drive = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/drive.readonly'] }).getClient();
const say = (...a) => console.log('形', ...a);
const found = new Set();
for (const t of ['works', 'growthLogs']) for (const d of (await db.collection(`users/${OWNER}/${t}`).get()).docs) for (const p of d.data().photos ?? []) if (String(p.type ?? '').startsWith('video/') && !String(p.ref).startsWith('pending:')) found.add(String(p.ref).split('|')[0]);
say('動画の数', found.size);
let n = 0;
for (const id of found) {
  n += 1;
  try {
    const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`;
    const size = Number((await drive.request({ url: `${base}?fields=size` })).data.size);
    let calls = 0;
    const read = async (from, to) => { calls += 1; return Buffer.from((await drive.request({ url: `${base}?alt=media`, headers: { Range: `bytes=${from}-${to - 1}` }, responseType: 'arraybuffer' })).data); };
    const boxes = (b, from, to) => { const o = []; let at = from; while (at + 8 <= to) { let s = b.readUInt32BE(at), h = 8; if (s === 1) { s = Number(b.readBigUInt64BE(at + 8)); h = 16; } else if (s === 0) s = to - at; if (s < h) break; o.push({ t: b.toString('latin1', at + 4, at + 8), at, body: at + h, end: Math.min(to, at + s) }); at += s; } return o; };
    let at = 0, moov = null; const top = [];
    while (at + 8 <= size && top.length < 60) { const h = await read(at, Math.min(size, at + 16)); let s = h.readUInt32BE(0); if (s === 1) s = Number(h.readBigUInt64BE(8)); else if (s === 0) s = size - at; const t = h.toString('latin1', 4, 8); if (s < 8) break; top.push(t); if (t === 'ftyp') say(n, 'ftyp', (await read(at + 8, at + 12)).toString('latin1')); if (t === 'moov') moov = [at, at + s]; at += s; }
    say(n, 'ならび', top.join(' '), '約', Math.round(size / 1e8) * 100, 'MB');
    const b = await read(...moov);
    const one = (l, t) => l.find((x) => x.t === t);
    const plan = await planVideo(read, size);
    const c = plan && cleanPart(plan, b, moov[0]);
    say(n, '渡せる形', Boolean(plan), '目次', b.length);
    for (const x of boxes(b, boxes(b, 0, b.length)[0].body, b.length)) {
      if (x.t !== 'trak') continue;
      const kids = boxes(b, x.body, x.end), mdia = one(kids, 'mdia'), md = boxes(b, mdia.body, mdia.end), hd = one(md, 'hdlr');
      const kind = b.toString('latin1', hd.body + 8, hd.body + 12);
      const tk = one(kids, 'tkhd');
      const minf = one(md, 'minf'), stbl = one(boxes(b, minf.body, minf.end), 'stbl'), st = boxes(b, stbl.body, stbl.end), sd = one(st, 'stsd');
      const e = boxes(b, sd.body + 8, sd.end);
      const names = e.map((y) => y.t);
      say(n, '列', kind, '中身の形', names.join(','), '使う印', b.readUInt32BE(tk.body) & 0xffffff, '組', b.readUInt16BE(tk.body + (b[tk.body] === 1 ? 46 : 34)), '数', b.readUInt32BE(one(st, 'stsz') ? one(st, 'stsz').body + 8 : sd.body + 4), kids.map((k) => k.t).join(' '), '|', st.map((k) => k.t).join(' '));
      if (kind === 'soun') for (const y of e) {
        const v = b.readUInt16BE(y.body + 8);
        const from = y.body + 28 + (v === 1 ? 16 : v === 2 ? 36 : 0);
        const inner = boxes(b, from, y.end);
        say(n, ' 音', y.t, '版', v, 'ch', b.readUInt16BE(y.body + 16), 'bit', b.readUInt16BE(y.body + 18), 'Hz', b.readUInt16BE(y.body + 24), inner.map((k) => `${k.t}:${b.subarray(k.body, Math.min(k.end, k.body + 60)).toString('hex')}`).join(' '));
      }
      if (c && (kind === 'soun' || kind === 'vide')) { let diff = 0; for (let i = x.at; i < x.end; i++) if (b[i] !== c[i]) diff += 1; say(n, ' 外したあとに変わったバイト', diff, '/', x.end - x.at); }
    }
    say(n, '読んだ回数', calls);
  } catch (e) { say(n, 'だめ', String(e?.response?.status ?? e?.message).slice(0, 80)); }
}
process.exit(0);
