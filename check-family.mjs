// 家族用アプリを公開したあと、本物のアドレスで「許していない人には何も出ない」ことを確かめる（family.yml の最後に動く）
//   GOOGLE_APPLICATION_CREDENTIALS=... node check-family.mjs
// 中身は表示しない（番号と、出たかどうかだけ）。確かめ用の利用者を1人作って、終わったら消す。家族の一覧には何も足さない。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('./functions/index.js', import.meta.url));
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.applicationDefault() });
const { site, name } = JSON.parse(readFileSync('src/family/app.json', 'utf8'));
const conf = readFileSync('src/config.ts', 'utf8');
const KEY = /apiKey: "([^"]+)"/.exec(conf)[1];
const OWNER = /const OWNER = "([^"]+)"/.exec(readFileSync('functions/index.js', 'utf8'))[1];
const HOME = `https://${site}.web.app`;
const SERVER = 'https://asia-northeast1-myme-c829c.cloudfunctions.net/family';
const UID = `family-check-${Date.now()}`;

let bad = 0;
const check = (label, ok, got) => {
  console.log(`${ok ? 'OK' : 'NG'} ${label}：${got}`);
  if (!ok) bad += 1;
};
const ask = async (url, token, init = {}) => {
  const r = await fetch(url, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  return { status: r.status, body: await r.text(), headers: r.headers };
};

const page = await ask(`${HOME}/`);
check('画面が開く', page.status === 200 && page.body.includes(`<title>${name}</title>`), page.status);
check('検索に出さない印', /noindex/.test(page.headers.get('x-robots-tag') ?? ''), page.headers.get('x-robots-tag'));

const paths = [['一覧', '/api/all'], ['写真', '/api/photo/x/0/s'], ['動画', '/api/photo/log-x/0/v?from=0&to=10'], ['動画の大きさ', '/api/photo/log-x/0/i'], ['AIに聞いたこと', '/api/ask'], ['無い道', '/api/nothing']];
const refused = async (who, token, status, code) => {
  for (const base of [HOME, SERVER]) {
    for (const [label, path] of paths) {
      const r = await ask(base + path, token);
      check(`${who}・${label}（${base === HOME ? 'アプリのアドレス' : 'サーバーのアドレス'}）`, r.status === status && r.body === JSON.stringify({ error: code }), r.status);
    }
  }
  const w = await ask(`${HOME}/api/words`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'x', workId: 'x', text: 'x' }) });
  check(`${who}・書き込み`, w.status === status, w.status);
  for (const [method, path] of [['POST', 'logs'], ['PUT', 'logs/x'], ['DELETE', 'logs/x'], ['POST', 'ask'], ['DELETE', 'ask/x']]) {
    const g = await ask(`${HOME}/api/${path}`, token, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'x', childId: 'x', date: '2026-01-01', content: 'x' }) });
    check(`${who}・文の記録 ${method}`, g.status === status, g.status);
  }
};
await refused('ログインしていない人', null, 401, 'login');
await refused('でたらめな印', 'aaa.bbb.ccc', 401, 'login');

try {
  const made = await admin.auth().createCustomToken(UID);
  const r = await ask(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${KEY}`, null, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: `${HOME}/` },
    body: JSON.stringify({ token: made, returnSecureToken: true }),
  });
  check('確かめ用の人がログインできた', r.status === 200, r.status);
  if (r.status === 200) {
    const token = JSON.parse(r.body).idToken;
    await refused('ログインしたけれど許していない人', token, 403, 'not-invited');
    const docs = 'https://firestore.googleapis.com/v1/projects/myme-c829c/databases/(default)/documents';
    for (const path of [`users/${OWNER}/works`, `users/${OWNER}/growthLogs`, `users/${OWNER}/settings/growthShare`, 'familyUploads', 'familyVideos']) {
      const d = await ask(`${docs}/${path}`, token);
      check(`許していない人が記録を直接読む（${path.split('/').slice(-1)}）`, d.status === 403, d.status);
    }
  }
} finally {
  await admin.auth().deleteUser(UID).catch(() => undefined);
}
// 用意が済んでいれば、サーバーが写真を読めるか・空のファイルに書けるかを、許可だけ見る（中身も名前も読まない。何も書かない）
const db = admin.firestore();
const share = (await db.doc(`users/${OWNER}/settings/growthShare`).get()).get('value') ?? {};
if (!share.folderId) console.log('-- 写真の用意は、まだ（本人が「用意する」を押す前）');
else {
  const { GoogleAuth } = require('google-auth-library');
  const drive = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/drive'] }).getClient();
  const may = async (id) => (await drive.request({ url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=${encodeURIComponent('size,capabilities(canDownload,canEdit,canRename)')}` }).catch(() => ({ data: null }))).data;
  const refs = (await db.collection(`users/${OWNER}/works`).limit(30).get()).docs.flatMap((d) => (d.data().photos ?? []).flatMap((p) => (String(p.ref).startsWith('pending:') ? [] : String(p.ref).split('|')))).slice(0, 40);
  const seen = await Promise.all(refs.map(may));
  const ok = seen.filter((x) => x?.capabilities?.canDownload).length;
  check('サーバーが写真を読める', ok === refs.length, `${ok}/${refs.length}`);
  // ドライブで開く動画（家族への許しの数だけ。名前も id も出さない）
  const movies = (await Promise.all(['works', 'growthLogs'].map((t) => db.collection(`users/${OWNER}/${t}`).get()))).flatMap((q) => q.docs.flatMap((d) => (d.data().photos ?? []).filter((p) => String(p.type ?? '').startsWith('video/'))));
  const looks = (await db.collection(`users/${OWNER}/videoLooks`).get()).docs.map((d) => Object.keys(d.data().people ?? {}).length);
  console.log(`-- 動画 ${movies.length}本、そのうちドライブで開くもの ${movies.filter((p) => p.linked === true || p.mute === true).length}本。家族に付いている見る許し ${looks.reduce((a, b) => a + b, 0)}`);
  const slots = await db.collection(`users/${OWNER}/workSlots`).get();
  const some = await Promise.all(slots.docs.slice(0, 5).map((d) => may(d.id)));
  const free = some.filter((x) => Number(x?.size ?? -1) === 0 && x.capabilities?.canEdit && x.capabilities?.canRename).length;
  check('サーバーが空のファイルに書ける', some.length > 0 && free === some.length, `${free}/${some.length}（空きは全部で${slots.size}）`);
}
const left = await admin.auth().getUser(UID).then(() => true, () => false);
check('確かめ用の人を消した', !left, left ? '残っている' : '残っていない');
console.log(bad === 0 ? '全部よかった' : `だめ ${bad}`);
process.exit(bad === 0 ? 0 : 1);
