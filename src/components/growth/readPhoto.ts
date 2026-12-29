// src/components/growth/readPhoto.ts — 選んだ写真から、一覧用の小さい写真・大きさ・撮った日を読む（元のファイルには触らない）
import { exifThumbOf, shotDateOf } from "../../domain/shotDate";
import { toDateString } from "../../utils/dateUtils";
import { smallOf } from "../../utils/image";

/** 一覧用の小さい写真の、長い辺 */
const SMALL = 800;

const shotOf = (file: File, head: Uint8Array): string => {
  const now = toDateString(new Date());
  const day = shotDateOf(head) ?? (file.lastModified ? toDateString(new Date(file.lastModified)) : now);
  return day > now ? now : day; // 時計のずれた写真で、先の日付にしない
};

export interface ReadPhoto {
  small: Blob | null;
  w: number;
  h: number;
  /** ブラウザで開けない形（HEIC など） */
  type?: string;
  /** 撮った日 */
  shot: string;
}

/** HEIC などブラウザで開けない形は、中に入っている小さい絵だけ使う（元のファイルはそのまま残る）。写真ではないもの・こわれたものは例外 */
export const readPhoto = async (file: File): Promise<ReadPhoto> => {
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const shot = shotOf(file, head);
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
