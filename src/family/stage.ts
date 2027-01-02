// src/family/stage.ts — 入れる画面で選んだ写真・動画の仮置き（残すまで。閉じても、次に開いた時に続きから）
//
// 印（ref）は「stage:…」。送る列に入ったものは「job:記録の id/何枚目か」。どちらも端末の中だけにあって、サーバーは知らない。
import { TOO_BIG, TooBig, movieType, readPhoto } from "../components/growth/readPhoto";
import { isMovie, type WorkPhoto } from "../domain/growth";
import { newId } from "../utils/id";
import { dropKv, getKv, kvIds, localDb, setKv, type JobPhoto } from "./local";

const HEAD = "stage:";
const MAX_PHOTO = 60 * 1024 * 1024;
const TOO_HEAVY = "写真が大きすぎて入れられない（60MBまで）";
/** 端末に控えられなくても（空きが無い・プライベートモード）、開いている間は使えるように */
const box = new Map<string, JobPhoto>();

/** 送り終わるまで、この端末では見られない形の写真 */
export class NotYet extends Error {}

/** この端末の中にある写真か */
export const atHand = (ref: string): boolean => ref.startsWith(HEAD) || ref.startsWith("job:");

export const stage = async (file: File): Promise<{ photo: WorkPhoto; shot: string }> => {
  if (file.size > MAX_PHOTO && movieType(file) === null) throw new Error(TOO_HEAVY);
  const { small, w, h, type, shot, mute } = await readPhoto(file);
  const ref = HEAD + newId();
  const rest = { w, h, ...(type ? { type } : {}), ...(mute ? { mute } : {}) };
  const photo: JobPhoto = { full: file, small, ...rest };
  box.set(ref, photo);
  void setKv(ref, photo);
  return { photo: { ref, ...rest }, shot };
};

const find = async (ref: string): Promise<JobPhoto | null> => {
  if (ref.startsWith(HEAD)) return box.get(ref) ?? (await getKv<JobPhoto>(ref));
  const [id, n] = ref.slice("job:".length).split("/");
  return (await localDb.jobs.get(id))?.photos[Number(n)] ?? null;
};
export const blobOf = async (ref: string, small: boolean): Promise<Blob> => {
  const p = await find(ref);
  if (!p) throw new Error("写真が見つかりません");
  // HEIC など、ブラウザで開けない形。こわれた絵を出さない（サーバーに着けば、見られる形に直して渡ってくる）
  if (p.type && !isMovie(p)) return p.small ?? Promise.reject(new NotYet());
  return (small && p.small) || p.full;
};
/** 送る列に入れる形にする。途中まで送った番号は引きつがない */
export const takeStaged = async (photos: WorkPhoto[]): Promise<JobPhoto[]> =>
  Promise.all(
    photos.map(async ({ ref }) => {
      const p = await find(ref);
      if (!p) throw new Error("写真が見つかりません");
      return { full: p.full, small: p.small, w: p.w, h: p.h, ...(p.type ? { type: p.type } : {}), ...(p.mute ? { mute: p.mute } : {}) };
    }),
  );
export const stillStaged = async (photos: WorkPhoto[]): Promise<Set<string>> => new Set((await Promise.all(photos.map(async (p) => (!atHand(p.ref) || (await find(p.ref)) ? p.ref : "")))).filter(Boolean));
export const unstage = async (refs: string[]): Promise<void> => {
  const mine = refs.filter((r) => r.startsWith(HEAD));
  mine.forEach((r) => box.delete(r));
  await dropKv(mine);
};
/** 書きかけに無い仮置きを捨てる（残した直後に落ちた時など） */
export const sweepStage = async (inUse: () => Promise<string[]>): Promise<void> => {
  const before = [...box.keys()];
  const keep = await inUse();
  const kept = (await kvIds(HEAD)).filter((r) => !box.has(r)); // 待っている間に選んだものは、捨てない
  await unstage([...before, ...kept].filter((r) => !keep.includes(r)));
};

export const stageProblem = (e: unknown): string => {
  if (e instanceof TooBig) return TOO_BIG;
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (text.includes(TOO_HEAVY)) return TOO_HEAVY;
  if (/この形の動画/.test(text)) return "その形の動画は入れられない（MP4・MOV だけ）";
  return "読めない写真か動画があった。ほかはそのまま入れられるよ";
};
