// src/components/hibi/uploadQueue.ts — 日記の写真・動画を「あとでまとめて」ドライブに上げる（2026-12-20）
//
// その場で上げると、電波やドライブの連携切れで失敗しやすい（特に大きい動画）。そこで：
//   * 選んだら端末（IndexedDB の別のデータベース MymeUploads）に置き、日記には「pending:控えのid」で入れて、すぐ保存できる
//   * 写真はドライブにつながっていればすぐ、動画は Wi-Fi のときに裏で上げる。日々の「今すぐ上げる」でも上げられる
//   * 上がったら日記の「pending:…」を本物（写真「大|小」／動画「video:id」）に差し替え、小さい絵はクラウド（photoThumbs）へ
//   * 差し替え先は localStorage myme.uploadDone にも控える（編集中の画面が古い pending のまま保存しても直せるように）
// 子どもの作品・文の記録の写真も同じ待ちに入れる（place: "works"。2026-12-29〜30）。置き場所は「MYME 作品」、差し替えるのは作品の記録、
// 小さい写真はクラウドに置かず端末の控えだけ（写真の置き場所はぜんぶドライブに、と本人）。
// 本体のデータベース（MymeDatabase）には触らない。
import Dexie, { type Table } from "dexie";
import type { LifeStore } from "../../domain/LifeStore";
import type { DiaryEntry, GrowthLog } from "../../domain/models";
import { DRAFT_PREFIX } from "../../domain/diaryDraft";
import { joinPhoto, videoRef } from "../../domain/photos";
import type { Work, WorkPhoto } from "../../domain/growth";
import { diaryQ, growthLogsQ, worksQ } from "../../store/queries";
import { DriveAuthError, driveService, type PhotoPlace } from "../../infrastructure/GoogleDriveService";
import { letFamilySee } from "../kiroku/linkedMovies";
import { saveThumb } from "./photoThumbs";

export const PENDING_PREFIX = "pending:";
export const isPending = (ref: string): boolean => ref.startsWith(PENDING_PREFIX);
const pendingId = (ref: string): string => ref.slice(PENDING_PREFIX.length);

interface UploadItem {
  id: string;
  kind: "photo" | "video";
  /** 写真は小さくした大きい写真、動画はそのまま */
  blob: Blob;
  /** 一覧用の小さい絵（写真は360px、動画は最初の1コマ。作れなければ無し） */
  poster: Blob | null;
  name: string;
  createdAt: number;
  /** どこの写真か。無ければ日記 */
  place?: PhotoPlace;
  /** 作品を入れる画面で選んだだけで、まだ「入れる」を押していない */
  staged?: boolean;
  /** 日記の動画を写す時の、元のドライブの id。中身は端末に落とさず、ドライブの中で写す（blob は空） */
  from?: string;
  /** 写さずに、元の場所のまま載せる（リンクで載せた動画） */
  link?: boolean;
  /** 大きい動画の、続きから送るための印 */
  session?: string;
  /** 区切って送るのがうまくいかなかった。次は1回で送る */
  plain?: boolean;
  /** 大きいほうだけ上がった時の id（途中で切れても、同じ写真を2つ置かない） */
  fullId?: string;
}

const qdb = new Dexie("MymeUploads") as Dexie & { items: Table<UploadItem, string> };
qdb.version(1).stores({ items: "id, createdAt" });

/* ---------------------------------------------------------- 上がった先の控え */
const DONE_KEY = "myme.uploadDone";
const readDone = (): Record<string, string> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
};
const markDone = (pid: string, ref: string): void => {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify({ ...readDone(), [pid]: ref }));
  } catch {
    /* 控えられなくても、日記の差し替えは済んでいる */
  }
};
/** 上がり済みの pending を本物に読みかえる（まだなら そのまま） */
export const resolveRef = (ref: string): string => (isPending(ref) ? readDone()[pendingId(ref)] ?? ref : ref);
export const resolveRefs = (refs: string[]): string[] => refs.map(resolveRef);

/* ---------------------------------------------------------- 待ちの数を知らせる */
const listeners = new Set<() => void>();
export const subscribeQueue = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const emit = (): void => listeners.forEach((fn) => fn());

/** 作品の元の写真がこれより多く待っているときは、携帯の電波では上げずに Wi-Fi を待つ */
const HEAVY = 40 * 1024 * 1024;
const worksBytes = (all: UploadItem[]): number => all.reduce((n, i) => n + (i.place === "works" && i.kind === "photo" && !i.staged ? i.blob.size : 0), 0);

/** wifi：写真がたくさんあって、Wi-Fi を待っている */
export const queueCounts = async (): Promise<{ photos: number; videos: number; wifi: boolean }> => {
  const all = (await qdb.items.toArray()).filter((i) => !i.staged);
  return { photos: all.filter((i) => i.kind === "photo").length, videos: all.filter((i) => i.kind === "video").length, wifi: !onWifi() && worksBytes(all) > HEAVY };
};

/** 端末に置いた小さい絵（まだ上がっていない写真・動画の一覧表示に使う） */
export const pendingPoster = async (ref: string): Promise<Blob | null> => (await qdb.items.get(pendingId(ref)))?.poster ?? null;

/** まだ上がっていない動画：端末にあればその中身、日記から写している途中なら元のドライブの id */
export const pendingMovie = async (ref: string): Promise<{ blob?: Blob; from?: string } | null> => {
  const it = await qdb.items.get(pendingId(ref));
  return it ? (it.from ? { from: it.from } : { blob: it.blob }) : null;
};

/** まだ上がっていない写真の、大きいほう */
export const pendingBlob = async (ref: string): Promise<Blob | null> => (await qdb.items.get(pendingId(ref)))?.blob ?? null;

export const pendingKind = async (ref: string): Promise<UploadItem["kind"] | null> => (await qdb.items.get(pendingId(ref)))?.kind ?? null;

/** 写真・動画を待ちに入れて、日記に入れる「pending:id」を返す */
export const enqueue = async (kind: UploadItem["kind"], blob: Blob, poster: Blob | null, name: string, place: PhotoPlace = "diary"): Promise<string> => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await qdb.items.put({ id, kind, blob, poster, name, createdAt: Date.now(), ...(place === "diary" ? {} : { place }) });
  emit();
  return `${PENDING_PREFIX}${id}`;
};

/**
 * 作品の写真を、選んだその場で端末に写しておく（元のファイルのまま。何十枚でもメモリに抱えない）。
 * 「残す」を押したら keepStagedAs、外したら dropIfStaged。どちらも無い分は、書きかけに入っていなければ、6時間たつと捨てる
 */
export const stageWork = async (original: Blob, small: Blob | null, name: string, more: { kind?: UploadItem["kind"]; from?: string; link?: boolean } = {}): Promise<string> => {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await qdb.items.put({ id, kind: more.kind ?? "photo", blob: original, poster: small, name, createdAt: Date.now(), place: "works", staged: true, ...(more.from ? { from: more.from } : {}), ...(more.link ? { link: true } : {}) });
  return `${PENDING_PREFIX}${id}`;
};
/** names：ドライブに置くときの名前（だれの・いつのが決まってから付ける） */
const keepStaged = async (names: Map<string, string>): Promise<void> => {
  await qdb.transaction("rw", qdb.items, async () => {
    for (const [ref, name] of names) await qdb.items.update(pendingId(ref), { staged: false, name });
  });
  emit();
};
/** 選んだだけの写真を、だれの・いつのに合わせた名前で待ちに入れる（元のファイルの .jpg・.heic などはそのまま）。前から付いていた写真には触らない */
export const keepStagedAs = async (photos: WorkPhoto[], when: string, nth = 0): Promise<void> => {
  const stamp = Date.now();
  const names = new Map<string, string>();
  for (const [i, p] of photos.entries()) {
    const it = isPending(p.ref) ? await qdb.items.get(pendingId(p.ref)) : undefined;
    if (it?.staged) names.set(p.ref, `${when}_${stamp}_${nth > 0 ? `${nth}-` : ""}${i + 1}${(/\.[A-Za-z0-9]{2,5}$/.exec(it.name)?.[0] ?? (it.kind === "video" ? ".mp4" : it.blob.type === "image/png" ? ".png" : ".jpg")).toLowerCase()}`);
  }
  if (names.size > 0) await keepStaged(names);
};
/** 書きかけに入っていた写真のうち、この端末にまだ控えがあるか、もう上がっているもの */
export const stillHere = async (photos: WorkPhoto[]): Promise<Set<string>> => {
  const here = await Promise.all(photos.map(async (p) => !isPending(p.ref) || resolveRef(p.ref) !== p.ref || (await qdb.items.where("id").equals(pendingId(p.ref)).count()) > 0));
  return new Set(photos.filter((_, i) => here[i]).map((p) => p.ref));
};
/** 保存しないで閉じた分だけを捨てる（保存した写真は、もう待ちに入っているので残る） */
export const dropIfStaged = async (refs: string[]): Promise<void> => {
  await qdb.items.where("id").anyOf(refs.filter(isPending).map(pendingId)).filter((i) => i.staged === true).delete();
};

/** Wi-Fi か（わからない端末では、携帯の電波と言われない限り Wi-Fi 扱い） */
export const onWifi = (): boolean => {
  const c = (navigator as Navigator & { connection?: { type?: string } }).connection;
  if (!c || !c.type || c.type === "unknown") return true;
  return c.type === "wifi" || c.type === "ethernet";
};

/** どの日記・作品にも、書きかけの下書きにも入っていない待ち（日記から外した写真など）は上げずに消す。選んですぐのものは残す */
/** 子どもの成長の書きかけ（recordDraft）に入っている写真。まだ残していないので上げないが、消しもしない */
export const RECORD_DRAFT = "myme.recordDraft:";
const inRecordDraft = (pid: string): boolean => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith(RECORD_DRAFT) && (localStorage.getItem(k) ?? "").includes(`${PENDING_PREFIX}${pid}`));
  } catch {
    return true; // 読めなければ残しておく
  }
};
const referenced = (pid: string, entries: DiaryEntry[], works: Work[], logs: GrowthLog[]): boolean => {
  const ref = `${PENDING_PREFIX}${pid}`;
  if (works.some((w) => w.photos.some((p) => p.ref === ref))) return true;
  if (logs.some((g) => g.photos?.some((p) => p.ref === ref))) return true;
  if (entries.some((e) => e.photos?.includes(ref))) return true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(DRAFT_PREFIX) && (localStorage.getItem(k) ?? "").includes(ref)) return true;
    }
  } catch {
    /* 読めなければ残しておく */
    return true;
  }
  return false;
};

/** 上がった写真の id に差し替える（差し替えるものが無ければそのまま） */
const resolveWork = <T extends { photos?: WorkPhoto[] }>(w: T): T => (w.photos?.some((p) => resolveRef(p.ref) !== p.ref) ? { ...w, photos: resolvePhotos(w.photos) } : w);
export const resolvePhotos = (list: WorkPhoto[]): WorkPhoto[] => list.map((p) => ({ ...p, ref: resolveRef(p.ref) }));

/** 大きい動画：区切って続きから。それがだめな時は、次から1回で送る */
const sendMovie = async (it: UploadItem): Promise<string> => {
  if (it.plain) return driveService.uploadLargeFile(it.blob, it.name, "works");
  try {
    return await driveService.uploadInParts(it.blob, it.name, "works", it.session, async (session) => void (await qdb.items.update(it.id, { session })));
  } catch (e) {
    if (e instanceof Error && !(e instanceof TypeError) && !(e instanceof DriveAuthError)) await qdb.items.update(it.id, { plain: true, session: undefined });
    throw e;
  }
};

let running = false;
/** 上げはじめ・終わりを知らせる（待ちの数の知らせとは別。いっしょにすると、待ちが残っている間ずっと回り続ける） */
const workingListeners = new Set<() => void>();
export const subscribeWorking = (fn: () => void): (() => void) => {
  workingListeners.add(fn);
  return () => workingListeners.delete(fn);
};
const setRunning = (on: boolean): void => {
  running = on;
  workingListeners.forEach((fn) => fn());
};
/** 上げている間にも頼まれたか（選んだばかりの写真など）。終わったらもう一回りする */
let again: { force: boolean } | null = null;
/** 今まさに上げている途中か（途中でアプリを開き直すとやり直しになる） */
export const isUploading = (): boolean => running;

/**
 * 待ちを上げる。写真はつながっていれば、動画は Wi-Fi か force のときだけ。
 * 上げたら日記の pending を差し替える。ドライブにつながっていなければ何もしない（つなぐのは押した操作の中で）。
 */
export const processQueue = async (store: LifeStore, opts: { force?: boolean } = {}): Promise<void> => {
  if (running) {
    again = { force: Boolean(opts.force || again?.force) };
    return;
  }
  if (!driveService.isSignedIn) return;
  setRunning(true);
  again = null;
  try {
    const all = await qdb.items.orderBy("createdAt").toArray();
    if (all.length === 0) return;
    // 写真を先に（大きい動画で、写真がずっと待たされないように）
    const items = [...all.filter((i) => i.kind === "photo"), ...all.filter((i) => i.kind === "video")];
    const waitWifi = !opts.force && !onWifi() && worksBytes(items) > HEAVY;
    // 前に上がったのに、日記に pending が残っているもの（編集画面が古いまま保存した等）を直す
    const done = readDone();
    for (const e of await store.get(diaryQ)) {
      if (e.photos?.some((r) => isPending(r) && done[pendingId(r)])) await store.editDiaryEntry(e.id, (cur) => ({ ...cur, photos: resolveRefs(cur.photos ?? []) }));
    }
    for (const w of await store.get(worksQ)) {
      if (w.photos.some((p) => isPending(p.ref) && done[pendingId(p.ref)])) await store.editWork(w.id, resolveWork);
    }
    for (const g of await store.get(growthLogsQ)) {
      if (g.photos?.some((p) => isPending(p.ref) && done[pendingId(p.ref)])) await store.editGrowthLog(g.id, resolveWork);
    }

    for (const it of items) {
      if (!driveService.isSignedIn) break;
      if (!referenced(it.id, await store.get(diaryQ), await store.get(worksQ), await store.get(growthLogsQ))) {
        if (Date.now() - it.createdAt > 6 * 60 * 60_000 && !inRecordDraft(it.id)) {
          await qdb.items.delete(it.id);
          emit();
        }
        continue; // まだ保存前の日記の分は、保存されてから
      }
      if (it.kind === "video" && !it.from && !opts.force && !onWifi()) continue;
      if (it.place === "works" && it.kind === "photo" && waitWifi) continue;
      try {
        let ref: string;
        if (it.kind === "video" && it.place !== "works") {
          const id = await driveService.uploadLargeFile(it.blob, it.name);
          if (it.poster) await saveThumb(store, `${id}#t`, it.poster);
          ref = videoRef(id);
        } else if (it.place === "works") {
          // 元のファイルのまま置く。1回で送れるのは5MBまでなので、大きいものは動画と同じ送り方で
          const full = it.fullId ?? (it.from && it.link ? it.from : it.from ? await driveService.copyInto(it.from, it.name, "works") : it.kind === "video" ? await sendMovie(it) : it.blob.size > 4.5 * 1024 * 1024 ? await driveService.uploadLargeFile(it.blob, it.name, "works") : await driveService.uploadPhoto(it.blob, it.name, "works"));
          if (!it.fullId) await qdb.items.update(it.id, { fullId: full });
          const thumb = it.poster ? await driveService.uploadPhoto(it.poster, `${it.name.replace(/\.[^.]+$/, "")}_小.jpg`, "works") : null;
          if (thumb && it.poster) await driveService.keepThumb(thumb, it.poster);
          if (it.link) await letFamilySee(store, full).catch((e: unknown) => console.warn(e)); // だめでも MYME では見られる
          ref = joinPhoto(full, thumb);
        } else {
          const full = await driveService.uploadPhoto(it.blob, it.name);
          if (it.poster) {
            const thumb = await driveService.uploadPhoto(it.poster, it.name.replace(/\.jpg$/, "_小.jpg"));
            await saveThumb(store, thumb, it.poster);
            ref = joinPhoto(full, thumb);
          } else ref = full;
        }
        markDone(it.id, ref);
        const pref = `${PENDING_PREFIX}${it.id}`;
        for (const w of (await store.get(worksQ)).filter((x) => x.photos.some((p) => p.ref === pref))) await store.editWork(w.id, resolveWork);
        for (const g of (await store.get(growthLogsQ)).filter((x) => x.photos?.some((p) => p.ref === pref))) await store.editGrowthLog(g.id, resolveWork);
        // 上げている間に本文を直しているかもしれないので、そのときの日記の写真だけを差し替える
        // （本人が書いたわけではないので updatedAt は動かさない。下書きより新しいかをこれで見ている）
        for (const e of (await store.get(diaryQ)).filter((x) => x.photos?.includes(pref))) {
          await store.editDiaryEntry(e.id, (cur) => ({ ...cur, photos: (cur.photos ?? []).map((r) => (r === pref ? ref : r)) }));
        }
        await qdb.items.delete(it.id);
        emit();
      } catch (e) {
        console.error(e);
        // 失敗したものは待ちに残して、次の機会にやり直す
      }
    }
  } finally {
    // ここでは知らせない。待ちが減ったときだけ知らせる（毎回知らせると、待ちが残っている間ずっと回り続ける）
    setRunning(false);
  }
  const more = again as { force: boolean } | null;
  again = null;
  if (more) await processQueue(store, more);
};

/**
 * 「入れる」「保存」を押した流れの中で呼ぶ。ドライブとの連携が切れていたら、ここでつなぎ直しておく
 * （押した操作の中なら、使っている最中に白い画面が急に出ることにはならない）。返ってきた関数を、記録を残し終わったあとに呼ぶと上げ始める。
 */
export const uploadNow = (store: LifeStore): (() => Promise<void>) => {
  const linked = driveService.isSignedIn || !driveService.wasLinked ? Promise.resolve(true) : driveService.trySilent();
  return () => linked.then(() => processQueue(store)).catch((e: unknown) => console.error(e));
};
