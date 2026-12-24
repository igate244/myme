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
const { GoogleAuth } = require("google-auth-library");

// 動くアカウントは Firebase の管理用サービスアカウント（このプロジェクトにはもともとある。Firestore を読める）。
// ドライブのファイルもこのアカウントに共有する（src/config.ts の SERVER_BACKUP_ACCOUNT と同じ）
const RUN_AS = "firebase-adminsdk-fbsvc@myme-c829c.iam.gserviceaccount.com";
setGlobalOptions({ region: "asia-northeast1", serviceAccount: RUN_AS });

admin.initializeApp();
const db = admin.firestore();
const OWNER = "8YEVD2vfQ1bt5NlRGKwCgHBCSY52"; // firestore.rules と同じ持ち主
const REGION = "asia-northeast1";
const SKIP = new Set(["photoThumbs"]); // 写真の小さい絵（作り直せる・重い）は入れない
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
