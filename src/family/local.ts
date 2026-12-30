// src/family/local.ts — 家族用アプリが、この端末に控えておくもの（最後に見た中身・これから送る写真・一度見た小さい写真）
//
// 共有を外された時と、ログアウトした時は、全部消す（wipe）。
import Dexie, { type Table } from "dexie";
import type { Work } from "../domain/growth";

export interface JobPhoto {
  full: Blob;
  small: Blob | null;
  w: number;
  h: number;
  type?: string;
  mute?: true;
  /** サーバーが受け取っている途中の番号 */
  fullId?: string;
  smallId?: string;
  fullDone?: boolean;
  smallDone?: boolean;
}
export interface Job {
  /** 作品の id。同じ id で送り直しても、2つにはならない */
  id: string;
  work: Omit<Work, "photos">;
  photos: JobPhoto[];
  createdAt: number;
  /** もう送り終わった（一覧に出てくるまで控えておく） */
  sent?: boolean;
  /** 送り直してもだめな理由 */
  bad?: string;
}

const db = new Dexie("family-app") as Dexie & { kv: Table<{ id: string; value: unknown }, string>; jobs: Table<Job, string> };
db.version(1).stores({ kv: "id", jobs: "id, createdAt" });
export const localDb = db;

const PHOTOS = "family-photos";
const keyOf = (ref: string): string => `/photo-cache/${ref}`;
/** 控えられない端末（容量・プライベートモード）でも、出すことはできる */
const photos = async (): Promise<Cache | null> => (typeof caches === "undefined" ? null : caches.open(PHOTOS).catch(() => null));
export const keepPhoto = async (ref: string, blob: Blob): Promise<void> => {
  const c = await photos();
  await c?.put(keyOf(ref), new Response(blob, { headers: { "Content-Type": blob.type || "image/jpeg" } })).catch(() => undefined);
};
export const keptPhoto = async (ref: string): Promise<Blob | null> => {
  const hit = await (await photos())?.match(keyOf(ref)).catch(() => undefined);
  return hit ? hit.blob() : null;
};

export const getKv = async <T>(id: string): Promise<T | null> => ((await db.kv.get(id).catch(() => undefined))?.value as T | undefined) ?? null;
export const setKv = async (id: string, value: unknown): Promise<void> => {
  await db.kv.put({ id, value }).catch((e: unknown) => console.error(e));
};

export const wipe = async (): Promise<void> => {
  await Promise.all([db.kv.clear(), db.jobs.clear()]).catch((e: unknown) => console.error(e));
  if (typeof caches !== "undefined") await caches.delete(PHOTOS).catch(() => undefined);
};
