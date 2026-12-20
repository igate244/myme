// src/components/hibi/photoThumbs.ts — 一覧に出す小さい写真（2026-12-20）
//
// ドライブの連携（トークン）は1時間で切れ、画面を出さずに取り直せないことが多い。
// そのたびに「ドライブにつなぐ」を押すのは面倒なので、小さい写真（1枚20〜40KB）をクラウド（Firestore）にも置いておき、
// 一覧はドライブにつながっていなくても出せるようにした。大きい写真は押したときだけドライブから読む。
//   探す順番：端末の控え → クラウド → ドライブ（つながっているとき。読めたらクラウドにも置く）
import type { LifeStore } from "../../domain/LifeStore";
import type { DiaryEntry } from "../../domain/models";
import { isVideo, splitPhoto, videoId } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { shrinkImage } from "../../utils/image";
import { isPending, pendingPoster, resolveRef } from "./uploadQueue";

export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error("読めませんでした"));
    r.readAsDataURL(blob);
  });

/** 小さい写真の呼び名（前の、大きい写真だけの形は「大きい写真の id#t」） */
const thumbKey = (ref: string): { key: string; driveId: string; needsShrink: boolean } => {
  // 動画はドライブから小さい絵を作れない（全部読むと重い）ので、driveId は空
  if (isVideo(ref)) return { key: `${videoId(ref)}#t`, driveId: "", needsShrink: false };
  const { full, thumb } = splitPhoto(ref);
  return thumb ? { key: thumb, driveId: thumb, needsShrink: false } : { key: `${full}#t`, driveId: full, needsShrink: true };
};

/** 一覧用の小さい写真のアドレス。ドライブにつながっていなくて、どこにも無ければ例外（DriveAuthError） */
export const thumbUrl = async (store: LifeStore, rawRef: string): Promise<string> => {
  // まだ上がっていない写真・動画は、端末に置いた小さい絵を出す（上がり済みなら本物で）
  const ref = resolveRef(rawRef);
  if (isPending(ref)) {
    const kept = await driveService.cachedThumb(`${ref}#t`);
    if (kept) return kept;
    const poster = await pendingPoster(ref);
    if (!poster) throw new Error("まだ上がっていない写真です");
    return driveService.keepThumb(`${ref}#t`, poster);
  }
  const { key, driveId, needsShrink } = thumbKey(ref);
  const kept = await driveService.cachedThumb(key);
  if (kept) return kept;
  try {
    const data = await store.getPhotoThumb(key);
    if (data) return driveService.keepThumb(key, await (await fetch(data)).blob());
  } catch (e) {
    console.error(e);
  }
  if (!driveId) throw new Error("動画の小さい絵がありません");
  const raw = await driveService.photoBlob(driveId);
  const small = needsShrink ? await shrinkImage(raw, 360, 0.72) : raw;
  void blobToDataUrl(small).then((d) => store.savePhotoThumb(key, d)).then(() => markSaved([key])).catch((e: unknown) => console.error(e));
  return driveService.keepThumb(key, small);
};

/** 写真を足したときに、小さい写真をクラウドにも置く */
export const saveThumb = async (store: LifeStore, thumbId: string, blob: Blob): Promise<void> => {
  try {
    await store.savePhotoThumb(thumbId, await blobToDataUrl(blob));
    markSaved([thumbId]);
  } catch (e) {
    console.error(e);
  }
};

/* ---------------------------------------- 前に置いた写真の小さい版を、つながっている間にクラウドへ */

const SAVED_KEY = "myme.thumbsSaved";
let savedCache: Set<string> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
const readSaved = (): Set<string> => {
  if (savedCache) return savedCache;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]");
    savedCache = new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    savedCache = new Set();
  }
  return savedCache;
};
const markSaved = (keys: string[]): void => {
  const s = readSaved();
  for (const k of keys) s.add(k);
  // 書き出しはまとめて（何千枚でも重くならないように）
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...s]));
    } catch {
      /* 控えられなくても困らない */
    }
  }, 2000);
};

export const isThumbSaved = (key: string): boolean => readSaved().has(key);

let backfilling = false;

/**
 * 日記についている写真のうち、小さい版がまだクラウドに無いものを置いていく（ドライブにつながっているときだけ、裏で静かに）。
 * 途中で連携が切れたらやめて、次につながったときに続きから。
 */
export const backfillThumbs = async (store: LifeStore, entries: DiaryEntry[]): Promise<void> => {
  if (backfilling || !driveService.isSignedIn) return;
  backfilling = true;
  try {
    const saved = readSaved();
    const todo = [...new Set(entries.flatMap((e) => e.photos ?? []))].filter((ref) => !isVideo(ref) && !isPending(ref) && !saved.has(thumbKey(ref).key));
    let i = 0;
    const work = async (): Promise<void> => {
      while (i < todo.length && driveService.isSignedIn) {
        const ref = todo[i];
        i += 1;
        const { key, driveId, needsShrink } = thumbKey(ref);
        try {
          if (!(await store.getPhotoThumb(key))) {
            const raw = await driveService.photoBlob(driveId);
            const small = needsShrink ? await shrinkImage(raw, 360, 0.72) : raw;
            await store.savePhotoThumb(key, await blobToDataUrl(small));
          }
          markSaved([key]);
        } catch (e) {
          console.error(e);
          if (!driveService.isSignedIn) return;
        }
      }
    };
    await Promise.all([work(), work(), work()]);
  } finally {
    backfilling = false;
  }
};
