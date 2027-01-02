// functions/index.js — 毎朝4時（日本時間）のサーバーのバックアップ（2026-12-23、本人「1でいこう」）
//
// MYME を開いていなくても、ログインしていなくても動く。Firestore の users/{持ち主} の下を全部読んで（写真の小さい絵は除く）、
// 本人のドライブの「MYME 毎朝」フォルダにある2つのファイルを上書きする：
//   ・MYME_毎朝バックアップ.json … 全部のデータ（ドライブの「版の履歴」に30日ほど前の日の分も残る）
//   ・MYME_ToDo.txt            … 期限切れ・今日・7日以内・期限なしの重要な ToDo（朝の報告で Claude が読む）
// ファイルは MYME（本人の Google の許可）が作り、このサーバーのサービスアカウント（RUN_AS）に「編集者」で共有してある。
// サービスアカウントはドライブに自分の容量を持てないので、新しいファイルは作らず、本人のファイルの中身だけ書き換える。
// ファイルの場所は users/{持ち主}/settings/serverBackup（MYME の設定の「毎朝4時のバックアップ」で作る）。
const { setGlobalOptions } = require("firebase-functions/v2");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { randomUUID } = require("node:crypto");
const { GoogleAuth } = require("google-auth-library");
const { createFamily } = require("./family");
const { geminiWith } = require("./familyAsk");

// 動くアカウントは Firebase の管理用サービスアカウント（このプロジェクトにはもともとある。Firestore を読める）。
// ドライブのファイルもこのアカウントに共有する（src/config.ts の SERVER_BACKUP_ACCOUNT と同じ）
const RUN_AS = "firebase-adminsdk-fbsvc@myme-c829c.iam.gserviceaccount.com";
setGlobalOptions({ region: "asia-northeast1", serviceAccount: RUN_AS });

admin.initializeApp();
const db = admin.firestore();
const OWNER = "8YEVD2vfQ1bt5NlRGKwCgHBCSY52"; // firestore.rules と同じ持ち主
const REGION = "asia-northeast1";
const SKIP = new Set(["photoThumbs", "workSlots", "familyAsk", "familyAskCount"]); // 写真の小さい絵（作り直せる・重い）と、家族の写真を受け取る空のファイルの一覧は入れない。sukulog で聞いたことは、聞いた人だけのものなので入れない
const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/drive"] });

const jstToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
const jstNow = () => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "short", timeStyle: "short" }).format(new Date());
const addDays = (d, n) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** users/{uid} の下を全部（サブの表もたどる） */
async function dumpDoc(ref) {
  const out = {};
  for (const col of await ref.listCollections()) {
    if (SKIP.has(col.id)) continue;
    const snap = await col.get();
    const docs = {};
    for (const d of snap.docs) {
      const sub = await dumpDoc(d.ref);
      docs[d.id] = Object.keys(sub).length ? { ...d.data(), __sub: sub } : d.data();
    }
    out[col.id] = docs;
  }
  return out;
}

function todoText(todos, today) {
  const open = (Array.isArray(todos) ? todos : []).filter((t) => t && typeof t.title === "string" && !t.doneAt);
  const week = addDays(today, 7);
  const line = (t) => `- ${t.important ? "！" : ""}${t.title}${t.due ? `（期限 ${md(t.due)}）` : ""}`;
  const sort = (a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || (b.important ? 1 : 0) - (a.important ? 1 : 0);
  const groups = [
    ["期限切れ", open.filter((t) => t.due && t.due < today)],
    ["今日", open.filter((t) => t.due === today)],
    ["7日以内", open.filter((t) => t.due && t.due > today && t.due <= week)],
    ["期限なしの重要", open.filter((t) => !t.due && t.important)],
  ];
  const parts = [`MYME ToDo（${today} の分。${jstNow()} に書き出し）`, `残りの ToDo は全部で ${open.length} 件`];
  for (const [label, list] of groups) {
    parts.push("", `${label}（${list.length}）`);
    for (const t of [...list].sort(sort)) parts.push(line(t));
  }
  return parts.join("\n") + "\n";
}

async function writeFile(id, body, mime) {
  const client = await auth.getClient();
  const res = await client.request({
    url: `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media&fields=id,modifiedTime`,
    method: "PATCH",
    headers: { "Content-Type": mime },
    body,
  });
  return res.data;
}

async function runBackup() {
  const today = jstToday();
  const cfgSnap = await db.doc(`users/${OWNER}/settings/serverBackup`).get();
  const cfg = cfgSnap.exists ? cfgSnap.get("value") : null;
  if (!cfg || !cfg.backupFileId || !cfg.todoFileId) throw new Error("まだ MYME の設定で「毎朝4時のバックアップ」を使い始めていない");

  const data = await dumpDoc(db.doc(`users/${OWNER}`));
  const json = JSON.stringify({ app: "MYME", kind: "serverBackup", exportedAt: new Date().toISOString(), date: today, data }, (k, v) =>
    v && typeof v === "object" && typeof v.toDate === "function" ? v.toDate().toISOString() : v,
  );
  const todos = data.settings && data.settings.todos ? data.settings.todos.value : [];
  const b = await writeFile(cfg.backupFileId, json, "application/json");
  const t = await writeFile(cfg.todoFileId, todoText(todos, today), "text/plain; charset=UTF-8");
  const result = { at: new Date().toISOString(), date: today, bytes: Buffer.byteLength(json), backupModified: b.modifiedTime, todoModified: t.modifiedTime };
  // うまくいったかを MYME の設定で見られるように残す（失敗も）
  await db.doc(`users/${OWNER}/settings/serverBackupLast`).set({ value: { ok: true, ...result } });
  logger.info("毎朝のバックアップ", result);
  return result;
}

async function recordError(e) {
  const message = e && e.message ? String(e.message).slice(0, 300) : String(e);
  logger.error("毎朝のバックアップに失敗", message);
  await db.doc(`users/${OWNER}/settings/serverBackupLast`).set({ value: { ok: false, at: new Date().toISOString(), error: message } }).catch(() => undefined);
}

exports.dailyBackup = onSchedule({ schedule: "0 4 * * *", timeZone: "Asia/Tokyo", region: REGION, memory: "512MiB", timeoutSeconds: 300 }, async () => {
  try {
    await runBackup();
  } catch (e) {
    await recordError(e);
    throw e;
  }
});

/** MYME の設定の「今すぐ試す」。持ち主のログイン（ID トークン）があるときだけ動く */
exports.serverBackupNow = onRequest({ region: REGION, cors: ["https://myme-c829c.web.app", "https://myme-c829c.firebaseapp.com"], memory: "512MiB", timeoutSeconds: 300 }, async (req, res) => {
  try {
    const token = (req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const who = token ? await admin.auth().verifyIdToken(token) : null;
    if (!who || who.uid !== OWNER) {
      res.status(403).json({ ok: false, error: "forbidden" });
      return;
    }
    const result = await runBackup();
    res.json({ ok: true, ...result });
  } catch (e) {
    await recordError(e);
    res.status(500).json({ ok: false, error: e && e.message ? String(e.message).slice(0, 300) : "failed" });
  }
});

/* ------------------------------------------------ 家族用アプリ（決まりは family.js） */

const FILES = "https://www.googleapis.com/drive/v3/files";
const headerOf = (res, name) => (res.headers && (typeof res.headers.get === "function" ? res.headers.get(name) : res.headers[name.toLowerCase()])) || "";
const partState = (res, total) => {
  if (res.status === 200 || res.status === 201) return { at: total, done: true };
  if (res.status !== 308) throw new Error(`写真を受け取れなかった (${res.status})`);
  const m = /-(\d+)$/.exec(String(headerOf(res, "range")));
  return { at: m ? Number(m[1]) + 1 : 0, done: false };
};
const drive = {
  async size(id) {
    const c = await auth.getClient();
    const r = await c.request({ url: `${FILES}/${encodeURIComponent(id)}?fields=size,trashed` });
    return r.data.trashed ? -1 : Number(r.data.size || 0);
  },
  async read(id, max) {
    const c = await auth.getClient();
    if ((await drive.size(id)) > max) return null;
    const r = await c.request({ url: `${FILES}/${encodeURIComponent(id)}?alt=media`, responseType: "arraybuffer" });
    return Buffer.from(r.data);
  },
  /** from〜to だけ読む（to は含まない）。動画の途中からの再生に使う */
  async range(id, from, to) {
    const c = await auth.getClient();
    const r = await c.request({ url: `${FILES}/${encodeURIComponent(id)}?alt=media`, headers: { Range: `bytes=${from}-${to - 1}` }, responseType: "arraybuffer" });
    if (r.status !== 206 && !(r.status === 200 && from === 0)) throw new Error(`動画を読めなかった (${r.status})`);
    return Buffer.from(r.data).subarray(0, to - from);
  },
  /** ドライブが作る縮めた絵（長い辺 2400px） */
  async preview(id) {
    const c = await auth.getClient();
    const r = await c.request({ url: `${FILES}/${encodeURIComponent(id)}?fields=thumbnailLink` });
    const link = r.data.thumbnailLink;
    if (!link || !/^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(link)) return null;
    const p = await c.request({ url: link.replace(/=s\d+[^=]*$/, "=s2400"), responseType: "arraybuffer" });
    return Buffer.from(p.data);
  },
  async start(id, name, type, size) {
    const c = await auth.getClient();
    const r = await c.request({
      url: `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=resumable&fields=id`,
      method: "PATCH",
      headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(size) },
      body: JSON.stringify({ name, mimeType: type }),
    });
    const url = headerOf(r, "location");
    if (!url) throw new Error("写真を受け取る準備ができなかった");
    return url;
  },
  async state(url, total) {
    return partState(await fetch(url, { method: "PUT", redirect: "manual", headers: { "Content-Range": `bytes */${total}` } }), total);
  },
  async put(url, bytes, at, total) {
    return partState(await fetch(url, { method: "PUT", redirect: "manual", headers: { "Content-Range": `bytes ${at}-${at + bytes.length - 1}/${total}` }, body: bytes }), total);
  },
};
const familyApi = createFamily({ db, verify: (t) => admin.auth().verifyIdToken(t), drive, owner: OWNER, newId: () => randomUUID(), gemini: geminiWith(fetch) });

/** 家族用アプリの Hosting の /api/** から来る。ほかのサイトから呼べる印（CORS）は付けない */
exports.family = onRequest({ region: REGION, memory: "1GiB", timeoutSeconds: 60, concurrency: 8, maxInstances: 4 }, async (req, res) => {
  const out = await familyApi(
    { method: req.method, path: req.path, query: req.query, token: (req.get("Authorization") || "").replace(/^Bearer\s+/i, ""), json: req.is("application/json") ? req.body : null, raw: req.rawBody },
    (e) => logger.error("家族用アプリ", e && e.message ? String(e.message).slice(0, 300) : "失敗"),
  );
  res.set("Cache-Control", "private, no-store");
  res.set("X-Content-Type-Options", "nosniff");
  res.status(out.status);
  if (out.bytes) res.type(out.type).send(out.bytes);
  else res.json(out.json);
});
