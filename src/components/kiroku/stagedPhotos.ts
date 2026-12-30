// src/components/kiroku/stagedPhotos.ts — 子どもの成長の「文の記録」に付ける写真と動画（2026-12-30 本人「ピアノ発表会！＋写真のように」）
//
// 日記の写真を選んだ時は、その1枚だけを写して「MYME 作品」に置く。日記の写真のフォルダは、家族用のアプリのサーバーに開けない。
import type { LifeStore } from "../../domain/LifeStore";
import type { DiaryEntry, GrowthLog } from "../../domain/models";
import type { Work, WorkPhoto } from "../../domain/growth";
import { isMovie } from "../../domain/growth";
import { isVideo, splitPhoto, videoId } from "../../domain/photos";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { plainPoster, smallOf, videoPoster } from "../../utils/image";
import { openStream } from "../../utils/videoStream";
import { growthLogsQ, worksQ } from "../../store/queries";
import { closeToFamily, linkedIds } from "./linkedMovies";
import { TOO_BIG, TooBig, readPhoto } from "../growth/readPhoto";
import { thumbUrl } from "../hibi/photoThumbs";
import { isPending, keepStagedAs, pendingBlob, pendingKind, resolvePhotos, resolveRef, stageWork, uploadNow } from "../hibi/uploadQueue";

/** 選んだファイルを端末に写して、記録に付ける形にする。保存するまでは仮置き。shot は撮った日 */
export const stageShot = async (file: File): Promise<{ photo: WorkPhoto; shot: string }> => {
  const { small, w, h, type, shot } = await readPhoto(file);
  return { photo: { ref: await stageWork(file, small, file.name, isMovie({ type }) ? { kind: "video" } : {}), w, h, ...(type ? { type } : {}) }, shot };
};
const stageFile = async (file: File): Promise<WorkPhoto> => (await stageShot(file)).photo;

/** その日の日記に付いている写真と動画 */
export const diaryPhotosOf = (entries: DiaryEntry[], date: string): string[] => [...new Set(entries.filter((e) => e.date === date).flatMap((e) => e.photos ?? []))];

/** ドライブにある日記の動画。スマホには落とさず、保存したあとドライブの中で写す */
const stageDiaryMovie = async (store: LifeStore, ref: string, date: string): Promise<WorkPhoto> => {
  const id = videoId(ref);
  const { type } = await linked(() => driveService.sizeAndType(id));
  const poster = await thumbUrl(store, ref).then(async (u) => (await fetch(u)).blob()).catch(() => plainPoster());
  const { w, h } = await smallOf(poster, 800);
  const kind = type.startsWith("video/") ? type : "video/mp4";
  return { ref: await stageWork(new Blob([]), poster, `${date}${kind === "video/quicktime" ? ".mov" : ".mp4"}`, { kind: "video", from: id }), w, h, type: kind };
};
/** もうドライブにある動画（選ぶ画面で選んだもの）を、元の場所のまま記録に付ける */
export const stageLinkedMovie = async (file: { id: string; name: string }): Promise<WorkPhoto> => {
  const { size, type } = await linked(() => driveService.sizeAndType(file.id));
  const kind = type === "video/x-m4v" ? "video/mp4" : type;
  if (!["video/mp4", "video/quicktime", "video/3gpp"].includes(kind) || size <= 0) throw new Error("この形の動画は入れられません");
  // 最初の1コマは、動画を少しだけ読んで作る（全部は落とさない）
  const poster = await (async () => {
    const s = await openStream({ size, part: 8 * 1024 * 1024, ask: (from, to) => driveService.askRange(file.id, from, to) });
    if (!s) return plainPoster();
    try {
      return await videoPoster(s.url, 800, 0.8);
    } finally {
      s.close();
    }
  })().catch(() => plainPoster());
  const { w, h } = await smallOf(poster, 800);
  return { ref: await stageWork(new Blob([]), poster, file.name, { kind: "video", from: file.id, link: true }), w, h, type: kind, linked: true };
};
/** 押した操作の中で、つながっていなければつないでから */
const linked = <T>(fn: () => Promise<T>): Promise<T> =>
  driveService.userAction(async () => {
    if (!driveService.isSignedIn) await driveService.accessToken();
    return fn();
  });

/** 日記の写真（動画）を1つ、成長の側に写す。押した操作の中で呼ぶ（ドライブの許可の画面が出ることがある） */
export const stageDiaryPhoto = async (store: LifeStore, raw: string, date: string): Promise<WorkPhoto> => {
  const ref = resolveRef(raw);
  if (isVideo(ref)) return stageDiaryMovie(store, ref, date);
  const blob = isPending(ref) ? await pendingBlob(ref) : await linked(() => driveService.photoBlob(splitPhoto(ref).full));
  if (!blob) throw new Error("ほかの端末で、まだ上がっていない写真");
  if (isPending(ref) && (await pendingKind(ref)) === "video") return stageFile(new File([blob], `${date}${blob.type === "video/quicktime" ? ".mov" : ".mp4"}`, { type: blob.type || "video/mp4" }));
  return stageFile(new File([blob], `${date}.jpg`, { type: blob.type || "image/jpeg" }));
};

export const photoProblem = (e: unknown): string => {
  if (e instanceof TooBig) return TOO_BIG;
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (/この形の動画/.test(text)) return "その形の動画は入れられない（MP4・MOV だけ）";
  if (/quota/i.test(text)) return "スマホの空きが足りなくて、入れられなかった";
  if (e instanceof DriveAuthError || /popup|closed|キャンセル|つなが/i.test(text)) return "ドライブにつながらなくて、日記の写真・動画を読めなかった。もう一度押してね";
  if (/fetch|network|load failed/i.test(text)) return "電波が切れたみたい。もう一度やってみてね";
  if (/ほかの端末/.test(text)) return "それは、入れた端末でまだドライブに上がっていないみたい";
  return "読めない写真か動画があった。ほかはそのまま入れられるよ";
};

/** ドライブに置く名前の、時期の所 */
const whenName = (r: { date?: string; nendo?: number }): string => r.date || (r.nendo === undefined ? "子どもの成長" : `${r.nendo}年度`);

/** 入れる画面から残すもの。写真だけ・作品は works、文のある記録は logs */
export interface Made {
  works: Work[];
  logs: GrowthLog[];
}

/** 新しく残す。押した流れの中で呼ぶ（1時間たつとドライブとの連携が切れているので、ここでつなぎ直す） */
export const addRecords = async (store: LifeStore, { works, logs }: Made): Promise<void> => {
  const all = [...works, ...logs];
  const upload = all.some((r) => r.photos?.some((p) => isPending(p.ref))) ? uploadNow(store) : null;
  if (works.length > 0) await store.addWorks(works);
  for (const g of logs) await store.saveGrowthLog(g);
  for (const [i, r] of all.entries()) await keepStagedAs(r.photos ?? [], whenName(r), all.length > 1 ? i + 1 : 0);
  void upload?.();
};

/** 作品を直す。写真を足したり外したりもできる */
export const saveWork = async (store: LifeStore, work: Work): Promise<void> => {
  const photos = resolvePhotos(work.photos);
  const upload = photos.some((p) => isPending(p.ref)) ? uploadNow(store) : null;
  const before = linkedIds((await store.get(worksQ)).find((w) => w.id === work.id)?.photos);
  await store.editWork(work.id, () => ({ ...work, photos: resolvePhotos(photos) }));
  await keepStagedAs(photos, whenName(work));
  void upload?.();
  void closeToFamily(store, before.filter((id) => !linkedIds(photos).includes(id))).catch((e: unknown) => console.warn(e));
};
export const dropWork = async (store: LifeStore, id: string): Promise<void> => {
  const before = linkedIds((await store.get(worksQ)).find((w) => w.id === id)?.photos);
  await store.deleteWork(id);
  void closeToFamily(store, before).catch((e: unknown) => console.warn(e));
};

/** 記録と写真を残す。写真は記録のあと、裏でドライブに上がる。押した流れの中で呼ぶ */
export const saveLogWithPhotos = async (store: LifeStore, log: GrowthLog, isNew: boolean): Promise<void> => {
  const { photos: list, ...rest } = log;
  const photos = resolvePhotos(list ?? []);
  const upload = photos.some((p) => isPending(p.ref)) ? uploadNow(store) : null;
  const next: GrowthLog = { ...rest, ...(photos.length > 0 ? { photos } : {}) };
  const before = linkedIds((await store.get(growthLogsQ)).find((g) => g.id === log.id)?.photos);
  // 直している間に写真が上がっていたら、上がったあとの印で残す
  if (isNew) await store.saveGrowthLog(next);
  else await store.editGrowthLog(log.id, () => ({ ...next, ...(photos.length > 0 ? { photos: resolvePhotos(photos) } : {}) }));
  await keepStagedAs(photos, whenName(log));
  void upload?.();
  void closeToFamily(store, before.filter((id) => !linkedIds(photos).includes(id))).catch((e: unknown) => console.warn(e));
};

/** 記録を消す。写真・動画はドライブに残る。リンクで載せた動画は、サーバーに付けた読む許しだけ外す */
export const dropLog = async (store: LifeStore, id: string): Promise<void> => {
  const before = linkedIds((await store.get(growthLogsQ)).find((g) => g.id === id)?.photos);
  await store.deleteGrowthLog(id);
  void closeToFamily(store, before).catch((e: unknown) => console.warn(e));
};
