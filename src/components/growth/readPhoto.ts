// src/components/growth/readPhoto.ts — 選んだ写真・動画から、一覧用の小さい写真・大きさ・撮った日を読む（元のファイルには触らない）
import { MAX_VIDEO } from "../../domain/growth";
import { exifThumbOf, shotDateOf, videoShotAt } from "../../domain/shotDate";
import { soundPlays } from "../../domain/videoSound";
import { toDateString } from "../../utils/dateUtils";
import { plainPoster, smallOf, videoPoster } from "../../utils/image";

/** 一覧用の小さい写真の、長い辺 */
const SMALL = 800;

const shotOf = (file: File, inside: string | null): string => {
  const now = toDateString(new Date());
  const day = inside ?? (file.lastModified ? toDateString(new Date(file.lastModified)) : now);
  return day > now ? now : day; // 時計のずれた写真で、先の日付にしない
};

export interface ReadPhoto {
  small: Blob | null;
  w: number;
  h: number;
  /** ブラウザで開けない形（HEIC など）か、動画（video/…） */
  type?: string;
  /** 撮った日 */
  shot: string;
  /** 動画の音が、ブラウザでは鳴らない形 */
  mute?: true;
}

/** 動画が大きすぎる */
export class TooBig extends Error {}
export const TOO_BIG = `動画は1本${MAX_VIDEO / 1024 / 1024}MBまで（ふつうの画質で4〜8分くらい）。短く切ると入れられるよ`;

const MOVIES: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", "3gp": "video/3gpp" };
/** 動画ならその種類。スマホで撮った形（MP4・MOV・3GP）だけ */
export const movieType = (file: File): string | null => {
  const ext = /\.(\w+)$/.exec(file.name)?.[1].toLowerCase() ?? "";
  if (Object.values(MOVIES).includes(file.type)) return file.type;
  if (file.type.startsWith("video/") || (!file.type && MOVIES[ext])) return MOVIES[ext] ?? "";
  return null;
};

const readMovie = async (file: File, type: string): Promise<ReadPhoto> => {
  const read = async (from: number, to: number): Promise<Uint8Array> => new Uint8Array(await file.slice(from, to).arrayBuffer());
  const mark = await read(4, 8);
  if (!type || String.fromCharCode(...mark) !== "ftyp") throw new Error("この形の動画は入れられません");
  if (file.size > MAX_VIDEO) throw new TooBig(TOO_BIG);
  const at = await videoShotAt(read, file.size).catch(() => null);
  const shot = shotOf(file, at === null ? null : toDateString(new Date(at)));
  // この端末で開けない動画でも、元のファイルは残せる。絵だけ、暗い1枚にしておく
  const poster = await videoPoster(file, SMALL, 0.8).catch((e: unknown) => (console.warn(e), plainPoster()));
  const { w, h } = await smallOf(poster, SMALL);
  const mute = !(await soundPlays(read, file.size).catch(() => true));
  return { small: poster, w, h, type, shot, ...(mute ? { mute } : {}) };
};

/** HEIC などブラウザで開けない形は、中に入っている小さい絵だけ使う（元のファイルはそのまま残る）。写真ではないもの・こわれたものは例外 */
export const readPhoto = async (file: File): Promise<ReadPhoto> => {
  const movie = movieType(file);
  if (movie !== null) return readMovie(file, movie);
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const shot = shotOf(file, shotDateOf(head));
  try {
    return { ...(await smallOf(file, SMALL)), shot };
  } catch (e) {
    const heif = /hei[cf]|avif/i.test(file.type) || /\.(hei[cf]|avif|dng)$/i.test(file.name);
    if (!heif) throw e;
    const type = file.type || "image/heic";
    const inside = exifThumbOf(head);
    if (!inside) return { small: null, w: 4, h: 3, type, shot };
    try {
      return { ...(await smallOf(new Blob([inside as BlobPart], { type: "image/jpeg" }), SMALL)), type, shot };
    } catch {
      return { small: null, w: 4, h: 3, type, shot };
    }
  }
};
