// functions/family.js — 家族用アプリの入口（2026-12-29、本人「ここだけ特定の人（家族）と共有」「こっちが決めた人しか入れないように」）
//
// 家族は Firestore にもドライブにも直接さわれない（firestore.rules は持ち主だけのまま）。全部ここを通す。
//   1. Google のログイン（ID トークン）を確かめる
//   2. 確認済みのメールが、持ち主の作った一覧（settings/growthShare）にいるかを、毎回見る。外したらその場で使えなくなる
//   3. 渡すのは、子どもの名前と誕生日・成長の記録・作品・ひとことだけ。日記・お金・ドライブのファイルの id は渡さない
//   4. 写真・動画は「どの作品の何枚目か」でだけ頼める。中の撮った場所などは外してから渡す（cleanPhoto.js・cleanVideo.js）
//   5. 家族の写真は、MYME が先に作っておいた空のファイル（workSlots）に書く（サーバーは自分ではドライブに新しいファイルを作れない）
// ここは firebase の部品を直接呼ばない（tests/family.test.ts で、にせの部品を渡して確かめる）。
const { createHash } = require("node:crypto");
const { cleanPhoto, kindOf } = require("./cleanPhoto");
const { createAsk } = require("./familyAsk");
const { planVideo, cleanPart, isVideoHead } = require("./cleanVideo");

const ID = /^[\w-]{1,128}$/;
/** 文の記録（growthLogs）に付いた写真・ひとことは、作品の id の代わりに「log-記録の id」で頼む（src/domain/growth.ts の LOG_ID と同じ） */
const LOG_ID = "log-";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ["art", "craft", "writing"];
/** 文の記録に付けられる印（src/domain/growth.ts の MARKS と同じ） */
const MARKS = [...KINDS, "dialogue", "skill", "event", "daily"];
/** 文の記録1件の長さ。はみ出した分を黙って切らずに、断る */
const MAX_TEXT = 20_000;
/** 1つの記録に付けられる写真・動画 */
const MAX_PHOTOS = 30;
const MB = 1024 * 1024;
const PART = 8 * MB;
const STEP = 256 * 1024;
const MAX_FILE = 60 * MB;
/** 動画1本（ふつうの画質で4分くらい。src/domain/growth.ts の MAX_VIDEO と同じ） */
const MAX_VIDEO = 500 * MB;
/** これより大きい写真は1回で返せない（上限32MB）ので、ドライブが作る縮めたものを渡す */
const MAX_READ = 25 * MB;
const WEEK = 8 * 24 * 3600_000;

class Stop extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const stop = (status, code) => {
  throw new Stop(status, code);
};

/** 同じ人の書き方のゆれをそろえる。Gmail は「.」を入れても入れなくても同じ人 */
const mailKey = (mail) => {
  const m = String(mail || "").trim().toLowerCase();
  const at = m.lastIndexOf("@");
  if (at < 1) return "";
  const host = m.slice(at + 1) === "googlemail.com" ? "gmail.com" : m.slice(at + 1);
  const name = m.slice(0, at);
  return `${host === "gmail.com" ? name.replace(/\./g, "") : name}@${host}`;
};

const isDay = (v) => {
  if (typeof v !== "string" || !DAY.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v;
};
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v) => (Array.isArray(v) ? v : []);
/** 写真1枚の印。何枚目かは、足したり外したりで変わるので、どの写真かはこれで言う（ドライブの id は分からない） */
const keyOf = (p) => createHash("sha256").update(String(p && p.ref)).digest("base64url").slice(0, 12);
/** 押したらドライブで開く動画（src/domain/growth.ts の opensInDrive と同じ）。サーバーは通さない */
const inDrive = (p) => isVideo(p.type) && (p.linked === true || p.mute === true) && !String(p.ref).startsWith("pending:");
const isVideo = (type) => typeof type === "string" && type.startsWith("video/");

const createFamily = ({ db, verify, drive, owner, now = Date.now, newId, gemini }) => {
  const root = `users/${owner}`;
  const doc = (path) => db.doc(`${root}/${path}`);
  const rows = async (table) => (await db.collection(`${root}/${table}`).get()).docs.map((d) => ({ ...d.data(), id: d.id }));

  const asking = createAsk({ db, doc, rows, stop, gemini, now });

  /** だれか。一覧にいなければ、何も渡さずに終わる */
  const who = async (token) => {
    let t;
    try {
      t = token ? await verify(token) : null;
    } catch {
      t = null;
    }
    if (!t) stop(401, "login");
    const snap = await doc("settings/growthShare").get();
    const share = (snap.exists && snap.get("value")) || {};
    if (t.uid === owner) return { id: "owner", name: text(share.me, 20) || "自分", owner: true, share };
    if (!t.email || t.email_verified !== true || !t.firebase || t.firebase.sign_in_provider !== "google.com") stop(403, "not-invited");
    const key = mailKey(t.email);
    const p = key ? list(share.people).find((x) => x && !x.removedAt && typeof x.id === "string" && x.id !== "owner" && mailKey(x.email) === key) : null;
    if (!p) stop(403, "not-invited");
    return { id: p.id, name: text(p.name, 20) || "家族", owner: false, share };
  };

  /** 本人が入れたもの（by なし）と、家族が入れたものを見分ける */
  const mine = (me, by) => (me.owner ? !by : by === me.id);
  /**
   * 記録・作品を直せる・消せるか。残すのは、一覧にいる人ならだれでも（2026-12-31 本人「家族も書けるようにする」）。
   * 家族は自分が入れたものだけ。本人は全部（家族が入れたものも。MYME でできることと同じ）
   */
  const mayEdit = (me, x) => me.owner || x.by === me.id;

  const childrenOf = (members) =>
    members
      .filter((m) => (m.role || "child") === "child")
      .sort((a, b) => String(a.birthDate || "9999").localeCompare(String(b.birthDate || "9999")) || (a.order || 0) - (b.order || 0))
      .map((m) => ({ id: m.id, name: text(m.name, 40), ...(typeof m.birthDate === "string" ? { birthDate: m.birthDate } : {}) }));

  /** ドライブの id の代わりに「作品の id/何枚目か」。ドライブで開く動画だけは、見る許しの付いている人（looks）にだけ id を渡す */
  const photosOut = (looks, id, photos) => list(photos).map((p, i) => ({ ref: `${id}/${i}`, k: keyOf(p), w: p.w, h: p.h, ...(p.type ? { type: p.type } : {}), ...(String(p.ref).startsWith("pending:") ? { wait: true } : {}), ...(inDrive(p) ? { drive: looks(String(p.ref).split("|")[0]) } : {}) }));
  /** 作品か、文の記録か */
  const placeOf = (id) => (id.startsWith(LOG_ID) ? `growthLogs/${id.slice(LOG_ID.length)}` : `works/${id}`);

  /** だれの記録か（src/domain/growth.ts の kidsOf と同じ）。2人以上なら childIds に全員、1人目は childId にも */
  const kidsOf = (x) => (Array.isArray(x.childIds) && x.childIds.length > 1 && x.childIds[0] === x.childId ? x.childIds : [x.childId]);
  const kidFields = (ids) => ({ childId: ids[0], ...(ids.length > 1 ? { childIds: ids } : {}) });
  /** 渡すのは、子どもの一覧に出している子だけ。1人も残らなければ、前と同じに1人目の印だけ（名前は渡らない） */
  const kidsOut = (known, x) => {
    const ids = kidsOf(x).filter((id) => known.has(id));
    return ids.length > 0 ? kidFields(ids) : { childId: x.childId };
  };

  /** 家族に渡す形。知らない項目は渡さない */
  const workOut = (me, looks, known, w) => ({
    id: w.id,
    ...kidsOut(known, w),
    ...(w.date ? { date: w.date } : {}),
    ...(w.nendo !== undefined ? { nendo: w.nendo } : {}),
    kind: w.kind,
    ...(Array.isArray(w.kinds) ? { kinds: w.kinds } : {}),
    ...(Array.isArray(w.marks) ? { marks: w.marks } : {}),
    photos: photosOut(looks, w.id, w.photos),
    ...(w.note ? { note: w.note } : {}),
    createdAt: w.createdAt || 0,
    ...(w.byName ? { byName: w.byName } : {}),
    ...(mine(me, w.by) ? { mine: true } : {}),
  });

  const all = async (me) => {
    const [members, logs, works, words, looked, slots, seen, canAsk] = await Promise.all([
      rows("familyMembers"),
      rows("growthLogs"),
      rows("works"),
      rows("workWords"),
      rows("videoLooks"),
      db.collection(`${root}/workSlots`).limit(3).get(),
      doc("settings/growthShareSeen").get(),
      asking.ready(),
    ]);
    const mayLook = new Map(looked.map((x) => [x.id, x.people || {}]));
    const looks = (fileId) => (me.owner || (mayLook.get(fileId) || {})[me.id] ? fileId : "");
    const last = (seen.exists && seen.get("value")) || {};
    if (!me.owner && !(now() - (last[me.id] || 0) < 10 * 60_000)) await doc("settings/growthShareSeen").set({ value: { [me.id]: now() } }, { merge: true });
    // 呼び名は、今の一覧のもの（あとで変えたら、前のひとことの名前も変わる）
    const names = new Map(list(me.share.people).map((p) => [p && p.id, p && text(p.name, 20)]));
    const nameOf = (x) => (x.by ? names.get(x.by) || x.byName || "家族" : text(me.share.me, 20) || "家族");
    const children = childrenOf(members);
    const known = new Set(children.map((c) => c.id));
    return {
      me: { id: me.id, name: me.name },
      children,
      logs: logs.map((g) => ({ id: g.id, ...kidsOut(known, g), date: g.date, content: g.content, tags: list(g.tags), createdAt: g.createdAt || 0, ...(g.nendo !== undefined ? { nendo: g.nendo } : {}), ...(list(g.photos).length > 0 ? { photos: photosOut(looks, LOG_ID + g.id, g.photos) } : {}), ...(g.by ? { by: "family", byName: nameOf(g) } : {}), ...(mine(me, g.by) ? { mine: true } : {}) })),
      works: works.map((w) => workOut(me, looks, known, w)),
      words: words.map((x) => ({ id: x.id, workId: x.workId, name: nameOf(x), text: x.text, createdAt: x.createdAt || 0, ...(mine(me, x.by) ? { mine: true } : {}) })),
      canAdd: slots.docs.length >= 2,
      // 本人が MYME で「用意する」を済ませたか。済むまで、サーバーは写真を読めない
      ready: Boolean(me.share.folderId),
      // 「AIに聞く」を出すか（本人が MYME に鍵を貼っているか。鍵そのものは渡さない）
      ask: canAsk,
      ...(me.owner ? { owner: true } : {}),
    };
  };

  /** ドライブに断られた（まだ許されていない・許しが外れた）。ただ読めないのとは分けて、画面で言えるように */
  const refused = (e) => [403, 404].includes(Number((e && e.response && e.response.status) || (e && e.status) || (e && e.code)));

  /** 頼まれた1枚（1本）。まだドライブに上がっていないものは無いのと同じ */
  const shotOf = async (id, n, k) => {
    if (id === LOG_ID) stop(404, "none");
    const snap = await doc(placeOf(id)).get();
    const photos = snap.exists ? list(snap.data().photos) : [];
    // 印が付いていれば、その写真だけ（足し引きで順番が変わっていても、ほかの写真を渡さない）
    const p = typeof k === "string" && k ? photos.find((x) => keyOf(x) === k) : photos[n];
    if (!p || typeof p.ref !== "string" || p.ref.startsWith("pending:")) stop(404, "none");
    const [full, small] = p.ref.split("|");
    return { full, small, type: p.type, away: inDrive(p) };
  };

  const photo = async (id, n, size, k) => {
    const { full, small, type } = await shotOf(id, n, k);
    let closed = false;
    const miss = (e) => {
      if (refused(e)) closed = true;
      return null;
    };
    if (size === "l") {
      const got = isVideo(type) ? null : await drive.read(full, MAX_READ).catch(miss);
      const clean = got && cleanPhoto(got);
      if (clean) return clean;
      // HEIC・とても大きい写真は、ドライブが作った縮めた絵（中身はやはり外してから）
      const made = await drive.preview(full).catch(miss);
      const ok = made && cleanPhoto(made);
      if (ok) return ok;
    }
    const got = small ? await drive.read(small, MAX_READ).catch(miss) : await drive.preview(full).catch(miss);
    const clean = got && cleanPhoto(got);
    return clean || stop(404, closed ? "closed" : "none");
  };

  /* ---------------------------------------------- 動画：少しずつ渡す。どこを残すかは1回決めたら控えておく */

  const plans = new Map();
  const planOf = async (fileId) => {
    const known = plans.get(fileId);
    if (known) return known;
    const ref = db.doc(`familyVideos/${fileId}`);
    const snap = await ref.get();
    let plan = snap.exists ? JSON.parse(snap.get("plan")) : null;
    if (!plan) {
      const size = await drive.size(fileId);
      plan = (size > 0 && (await planVideo((from, to) => drive.range(fileId, from, to), size))) || { size, bad: true };
      const text = JSON.stringify(plan);
      if (size > 0 && text.length < 900_000) await ref.set({ plan: text, at: now() });
    }
    plans.set(fileId, plan);
    if (plans.size > 20) plans.delete(plans.keys().next().value);
    return plan;
  };
  const video = async (id, n, k) => {
    const { full, type, away } = await shotOf(id, n, k);
    if (!isVideo(type) || away) stop(404, "none");
    const plan = await planOf(full).catch((e) => (refused(e) ? stop(404, "closed") : Promise.reject(e)));
    if (plan.bad) stop(415, "cannot-clean"); // 撮った場所を外せない形は、渡さない
    return { full, plan };
  };
  const videoInfo = async (id, n, k) => ({ size: (await video(id, n, k)).plan.size });
  const videoPart = async (id, n, query) => {
    const from = Number(query && query.from);
    const to = Number(query && query.to);
    const { full, plan } = await video(id, n, query.k);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > plan.size || to - from > PART) stop(400, "range");
    const got = await drive.range(full, from, to).catch((e) => (refused(e) ? stop(404, "closed") : Promise.reject(e)));
    if (got.length !== to - from) stop(502, "short");
    return { bytes: cleanPart(plan, got, from), type: "video/mp4" };
  };

  /* ---------------------------------------------- 写真を受け取る（8MBずつ、続きから送れる） */

  const uploadRef = (id) => db.doc(`familyUploads/${id}`);
  const upload = async (me, id) => {
    const snap = await uploadRef(id).get();
    const u = snap.exists ? snap.data() : null;
    if (!u || u.by !== me.id) stop(404, "none");
    return u;
  };

  /** 途中でやめたままの分の、空のファイルを返す */
  const tidy = async () => {
    const old = await db.collection("familyUploads").where("createdAt", "<", now() - WEEK).limit(10).get();
    for (const d of old.docs) {
      const u = d.data();
      if (!u.done && (await drive.size(u.fileId).catch(() => -1)) === 0) await doc(`workSlots/${u.fileId}`).set({ at: now() });
      await d.ref.delete();
    }
  };

  const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "image/heif": ".heic", "image/avif": ".avif", "video/mp4": ".mp4", "video/quicktime": ".mov", "video/3gpp": ".3gp" };
  const startUpload = async (me, body) => {
    const size = body.size;
    const type = typeof body.type === "string" && EXT[body.type] ? body.type : "image/jpeg";
    if (!Number.isInteger(size) || size < 1 || size > (isVideo(type) ? MAX_VIDEO : MAX_FILE)) stop(400, "size");
    await tidy().catch(() => undefined);
    const id = newId();
    for (let i = 0; i < 6; i++) {
      const free = (await db.collection(`${root}/workSlots`).limit(12).get()).docs;
      if (free.length === 0) stop(503, "full");
      const slot = free[Math.floor(Math.random() * free.length)];
      // 同じ空きを2人で取らない
      const got = await db.runTransaction(async (t) => {
        const cur = await t.get(slot.ref);
        if (!cur.exists) return false;
        t.delete(slot.ref);
        t.set(uploadRef(id), { by: me.id, fileId: slot.id, size, type, at: 0, done: false, createdAt: now() });
        return true;
      });
      if (!got) continue;
      // もう中身のあるファイルには、ぜったいに書かない
      if ((await drive.size(slot.id).catch(() => -1)) !== 0) {
        await uploadRef(id).delete();
        continue;
      }
      const day = new Date(now() + 9 * 3600_000).toISOString().slice(0, 10);
      const session = await drive.start(slot.id, `${day}_${me.name}_${id.slice(0, 6)}${body.small ? "_小" : ""}${EXT[type]}`, type, size);
      await uploadRef(id).set({ session }, { merge: true });
      return { id };
    }
    return stop(503, "busy");
  };
  const uploadState = async (me, id) => {
    const u = await upload(me, id);
    if (u.done || !u.session) return { at: u.done ? u.size : u.at, done: u.done };
    const s = await drive.state(u.session, u.size);
    if (s.at !== u.at || s.done) await uploadRef(id).set({ at: s.at, done: s.done }, { merge: true });
    return s;
  };
  const putPart = async (me, id, at, bytes) => {
    const u = await upload(me, id);
    if (u.done) return { at: u.size, done: true };
    if (at !== u.at) return { at: u.at, done: false };
    const end = at + bytes.length;
    if (bytes.length < 1 || bytes.length > PART || end > u.size || (end < u.size && bytes.length % STEP !== 0)) stop(400, "part");
    if (at === 0 && !(isVideo(u.type) ? isVideoHead(bytes) : kindOf(bytes))) stop(400, "not-photo");
    const s = await drive.put(u.session, bytes, at, u.size);
    await uploadRef(id).set({ at: s.at, done: s.done }, { merge: true });
    return s;
  };

  /* ---------------------------------------------- 作品とひとこと */

  /** だれの。知らない人が1人でも混ざっていれば断る。old：直す前の記録。sukulog に出していない子は、外さずに残す */
  const whose = async (body, old) => {
    const order = childrenOf(await rows("familyMembers")).map((c) => c.id);
    const before = old ? kidsOf(old) : [];
    // 1人しか知らない前の画面から来た時は、1人目が同じなら、だれのは触っていない
    if (old && !Array.isArray(body.childIds) && body.childId === before.find((id) => order.includes(id))) return kidFields(before);
    const ids = Array.isArray(body.childIds) ? body.childIds : [body.childId];
    if (ids.length === 0 || ids.some((id) => !order.includes(id) && !before.includes(id))) stop(400, "child");
    return kidFields([...order.filter((id) => ids.includes(id)), ...before.filter((id) => !order.includes(id))]);
  };
  /** いつの。先の日付や、ありえない年度は断る */
  const whenOf = (body) => {
    const year = new Date(now() + 9 * 3600_000).getUTCFullYear();
    const tomorrow = new Date(now() + 33 * 3600_000).toISOString().slice(0, 10);
    return isDay(body.date) && body.date <= tomorrow ? { date: body.date } : Number.isInteger(body.nendo) && body.nendo > 1950 && body.nendo <= year ? { nendo: body.nendo } : stop(400, "when");
  };
  /** 付けられる印だけを、決まった順に。前から付いている、ここに無い印（その他など）は、送ってきた時だけ残す */
  const marksOf = (sent, before) => [...MARKS, ...list(before).filter((t) => !MARKS.includes(t))].filter((t) => list(sent).includes(t));
  /** 作品のことば。長すぎる時は、切って残さずに断る */
  const noteOf = (body) => {
    const note = typeof body.note === "string" ? body.note.trim() : "";
    return note.length > MAX_TEXT ? stop(400, "text") : note;
  };
  /** 作品の項目（src/domain/growth.ts の kindFields と同じ形） */
  const workFields = async (body, old) => {
    const kids = await whose(body, old);
    const when = whenOf(body);
    const marks = marksOf(body.marks, old && old.marks);
    const kinds = KINDS.filter((k) => marks.includes(k));
    const note = noteOf(body);
    return { ...kids, ...when, kind: kinds[0] || "art", ...(kinds.length > 1 ? { kinds } : {}), ...(kinds.length === 0 || marks.length > kinds.length ? { marks } : {}), ...(note ? { note } : {}) };
  };
  /** old：直す前の記録。もう付いている、絵・工作・作文でない印は sukulog では選べないので、直しても残す */
  const fields = async (body, old = null) => {
    if (Array.isArray(body.marks)) return workFields(body, old);
    // v3.26 までの画面と、その時に端末に残った「これから送る分」から
    const other = old && Array.isArray(old.marks) ? old.marks.filter((m) => !KINDS.includes(m)) : null;
    const kids = await whose(body, old);
    const when = whenOf(body);
    const kinds = KINDS.filter((k) => list(body.kinds).includes(k));
    if (kinds.length === 0 && !other) stop(400, "kind");
    const note = noteOf(body);
    return { ...kids, ...when, kind: kinds[0] || "art", ...(kinds.length > 1 ? { kinds } : {}), ...(other && (other.length > 0 || kinds.length === 0) ? { marks: [...kinds, ...other] } : {}), ...(note ? { note } : {}) };
  };

  /**
   * 送り終わった写真・動画を、記録に付ける形に。自分が送ったものだけ。同じものは2回使えない。
   * path：直して足す時の、その記録。again は、もう足し終わっていた（返事が届かなくて、もう一度送ってきた）
   */
  const takePhotos = async (me, list_, min, path) => {
    const sent = list(list_);
    if (sent.length < min || sent.length > MAX_PHOTOS) stop(400, "photos");
    const used = [];
    const docs = new Map();
    let again = false;
    const fileOf = async (id) => {
      if (typeof id !== "string" || !ID.test(id)) stop(400, "photos");
      const u = await upload(me, id);
      if (!u.done || used.includes(id) || (u.used && u.used !== path)) stop(400, "photos");
      if (u.used) again = true;
      used.push(id);
      docs.set(id, u);
      return u;
    };
    const photos = [];
    for (const p of sent) {
      const full = await fileOf(p && p.full);
      const small = p.small ? await fileOf(p.small) : null;
      const side = (v) => (Number.isFinite(v) && v > 0 && v < 100_000 ? Math.round(v) : 1);
      photos.push({ ref: small ? `${full.fileId}|${small.fileId}` : full.fileId, w: side(p.w), h: side(p.h), ...(isVideo(full.type) || (p.type && full.type !== "image/jpeg") ? { type: full.type } : {}), ...(isVideo(full.type) && p.mute === true ? { mute: true } : {}) });
    }
    return { photos, used, docs, again };
  };
  const addWork = async (me, body) => {
    if (typeof body.id !== "string" || !ID.test(body.id) || body.id.startsWith(LOG_ID)) stop(400, "id");
    const ref = doc(`works/${body.id}`);
    const old = await ref.get();
    // 返事が届かなくてもう一度送ってきた時は、2つ作らない
    if (old.exists) return mine(me, old.data().by) ? { ok: true } : stop(409, "taken");
    const base = await fields(body);
    const { photos, used } = await takePhotos(me, body.photos, 1);
    await ref.set({ id: body.id, ...base, photos, createdAt: now(), ...(me.owner ? {} : { by: me.id, byName: me.name }) });
    for (const id of used) await uploadRef(id).delete();
    return { ok: true, keys: photos.map(keyOf) };
  };
  /** 直せる・消せるものだけ。ひとことも同じ（家族は自分の分、本人は全部。MYME と同じ） */
  const ownOf = (me, snap) => {
    if (!snap.exists) stop(404, "gone");
    if (!mayEdit(me, snap.data())) stop(403, "not-yours");
    return snap.data();
  };
  /**
   * 直す。写真は、外すもの（drop：印）と足すもの（add：送り終わった番号）だけを受け取る。
   * 言われなかった写真はいつも残す（前の画面から直しても、MYME で足したばかりでも、消えない）。
   * next(old, 写真の数)：直したあとの、写真のほかの項目
   */
  const change = async (me, path, body, next) => {
    ownOf(me, await doc(path).get());
    const { photos: added, docs, again } = await takePhotos(me, body.add, 0, path);
    // もう足し終わっていた。そのあとで直していたら、直したほうのまま
    if (again) return { ok: true, keys: added.map(keyOf) };
    const drop = list(body.drop);
    await db.runTransaction(async (t) => {
      const old = ownOf(me, await t.get(doc(path)));
      const before = list(old.photos);
      const photos = [...before.filter((p) => !drop.includes(keyOf(p))), ...added];
      if (photos.length > Math.max(MAX_PHOTOS, before.length)) stop(400, "photos");
      // 作品は、写真が1枚も無いと一覧で見られなくなる
      if (photos.length === 0 && before.length > 0 && path.startsWith("works/")) stop(400, "photos");
      const { photos: _p, ...rest } = await next(old, photos.length);
      t.set(doc(path), { ...rest, ...(photos.length > 0 || path.startsWith("works/") ? { photos } : {}) });
      for (const [id, u] of docs) t.set(uploadRef(id), { ...u, used: path });
    });
    return { ok: true, keys: added.map(keyOf) };
  };
  const editWork = (me, id, body) =>
    change(me, `works/${id}`, body, async (old) => {
      const { childId: _c, childIds: _cs, date: _d, nendo: _n, note: _t, kind: _k, kinds: _ks, marks: _m, ...rest } = old;
      return { ...rest, ...(await fields(body, old)) };
    });

  /* ---------------------------------------------- 文の記録（写真が付いていることもある） */

  const logFields = async (body, old, photos) => {
    const kids = await whose(body, old);
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if ((!content && photos === 0) || content.length > MAX_TEXT) stop(400, "text");
    return { ...kids, date: "", ...whenOf(body), content, tags: marksOf(body.tags, old && old.tags) };
  };
  const editLog = (me, id, body) =>
    change(me, `growthLogs/${id}`, body, async (old, photos) => {
      const { childId: _c, childIds: _cs, nendo: _n, ...rest } = old;
      return { ...rest, ...(await logFields(body, old, photos)) };
    });
  const addLog = async (me, body) => {
    if (typeof body.id !== "string" || !ID.test(body.id)) stop(400, "id");
    const ref = doc(`growthLogs/${body.id}`);
    const old = await ref.get();
    if (old.exists) {
      if (!mine(me, old.data().by)) stop(409, "taken");
      // 返事が届かなくて、もう一度送ってきた。2つ作らない。そのあとで直していたら、直したほうのまま
      if (Array.isArray(body.photos)) return { ok: true };
      // v3.26 の「書く」は、書き足してから同じ id で送り直してくる。新しいほうの文にする
      return editLog(me, body.id, body);
    }
    // だれが書いたかは、サーバーが付ける（送ってきた名前は見ない）
    const base = await logFields(body, null, list(body.photos).length);
    const { photos, used } = await takePhotos(me, body.photos, 0);
    await ref.set({ id: body.id, ...base, ...(photos.length > 0 ? { photos } : {}), createdAt: now(), ...(me.owner ? {} : { by: me.id, byName: me.name }) });
    for (const id of used) await uploadRef(id).delete();
    return { ok: true, keys: photos.map(keyOf) };
  };

  const drop = async (me, path) => {
    ownOf(me, await doc(path).get());
    await doc(path).delete(); // ドライブの写真は残る
    return { ok: true };
  };
  const addWord = async (me, body) => {
    const t = text(body.text, 500);
    if (typeof body.id !== "string" || !ID.test(body.id) || typeof body.workId !== "string" || !ID.test(body.workId) || body.workId === LOG_ID || !t) stop(400, "word");
    if (!(await doc(placeOf(body.workId)).get()).exists) stop(404, "none");
    const ref = doc(`workWords/${body.id}`);
    const old = await ref.get();
    if (old.exists) return mine(me, old.data().by) ? { ok: true } : stop(409, "taken");
    await ref.set({ id: body.id, workId: body.workId, text: t, createdAt: now(), byName: me.name, ...(me.owner ? {} : { by: me.id }) });
    return { ok: true };
  };

  /** AI に渡す分。画面に渡しているもの（all）と同じ関所を通った、成長の記録だけ */
  const askBook = async (me) => {
    const { children, logs, works, words } = await all(me);
    return { children, logs, works, words };
  };

  const route = async ({ method, path, query, token, json, raw }) => {
    // いちばん先に、だれかを確かめる。だめなら、その道があるかどうかも教えない
    const me = await who(token);
    const [a, b, c, d, extra] = String(path).replace(/^\/api\//, "").split("/");
    if (extra !== undefined || (b !== undefined && !ID.test(b))) stop(404, "none");
    const body = json && typeof json === "object" ? json : {};
    const is = (m, name, depth) => method === m && a === name && [b, c, d].filter((x) => x !== undefined).length === depth;
    if (is("GET", "all", 0)) return { json: await all(me) };
    if (is("GET", "photo", 3) && /^\d{1,2}$/.test(c) && (d === "s" || d === "l")) return photo(b, Number(c), d, query && query.k);
    if (is("GET", "photo", 3) && /^\d{1,2}$/.test(c) && d === "i") return { json: await videoInfo(b, Number(c), query && query.k) };
    if (is("GET", "photo", 3) && /^\d{1,2}$/.test(c) && d === "v") return videoPart(b, Number(c), query);
    if (is("POST", "upload", 0)) return { json: await startUpload(me, body) };
    if (is("GET", "upload", 1)) return { json: await uploadState(me, b) };
    if (is("PUT", "upload", 1)) return { json: await putPart(me, b, Number(query && query.at), raw || Buffer.alloc(0)) };
    if (is("POST", "works", 0)) return { json: await addWork(me, body) };
    if (is("PUT", "works", 1)) return { json: await editWork(me, b, body) };
    if (is("DELETE", "works", 1)) return { json: await drop(me, `works/${b}`) };
    if (is("POST", "logs", 0)) return { json: await addLog(me, body) };
    if (is("PUT", "logs", 1)) return { json: await editLog(me, b, body) };
    if (is("DELETE", "logs", 1)) return { json: await drop(me, `growthLogs/${b}`) };
    if (is("GET", "ask", 0)) return { json: await asking.history(me) };
    if (is("POST", "ask", 0)) return { json: await asking.ask(me, body, () => askBook(me)) };
    if (is("DELETE", "ask", 1)) return { json: await asking.remove(me, b) };
    if (is("POST", "words", 0)) return { json: await addWord(me, body) };
    if (is("DELETE", "words", 1)) return { json: await drop(me, `workWords/${b}`) };
    return stop(404, "none");
  };

  /** 返事：{ status, json } か { status, bytes, type }。中の事情は外に出さない */
  return async (req, log = () => undefined) => {
    try {
      return { status: 200, ...(await route(req)) };
    } catch (e) {
      if (e instanceof Stop) return { status: e.status, json: { error: e.code } };
      log(e);
      return { status: 500, json: { error: "failed" } };
    }
  };
};

module.exports = { createFamily, mailKey };
