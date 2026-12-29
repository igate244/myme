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

const paths = [['一覧', '/api/all'], ['写真', '/api/photo/x/0/s'], ['無い道', '/api/nothing']];
const refused = async (who, token, status, code) => {
  for (const base of [HOME, SERVER]) {
    for (const [label, path] of paths) {
      const r = await ask(base + path, token);
      check(`${who}・${label}（${base === HOME ? 'アプリのアドレス' : 'サーバーのアドレス'}）`, r.status === status && r.body === JSON.stringify({ error: code }), r.status);
    }
  }
  const w = await ask(`${HOME}/api/words`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'x', workId: 'x', text: 'x' }) });
  check(`${who}・書き込み`, w.status === status, w.status);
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
    for (const path of [`users/${OWNER}/works`, `users/${OWNER}/growthLogs`, `users/${OWNER}/settings/growthShare`, 'familyUploads']) {
      const d = await ask(`${docs}/${path}`, token);
      check(`許していない人が記録を直接読む（${path.split('/').slice(-1)}）`, d.status === 403, d.status);
    }
  }
} finally {
  await admin.auth().deleteUser(UID).catch(() => undefined);
}
const left = await admin.auth().getUser(UID).then(() => true, () => false);
check('確かめ用の人を消した', !left, left ? '残っている' : '残っていない');
console.log(bad === 0 ? '全部よかった' : `だめ ${bad}`);
process.exit(bad === 0 ? 0 : 1);
