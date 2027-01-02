// src/family/local.ts — 家族用アプリが、この端末に控えておくもの（最後に見た中身・これから送る写真・一度見た小さい写真）
//
// 共有を外された時と、ログアウトした時は、全部消す（wipe）。
import Dexie, { type Table } from "dexie";
import type { Work, WorkPhoto } from "../domain/growth";
import type { GrowthLog } from "../domain/models";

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
  /** 記録の id。同じ id で送り直しても、2つにはならない */
  id: string;
  work: Omit<Work, "photos">;
  /** 文のある記録（v3.27〜）。写真は無いこともある。前の版に戻しても開けるように、work にも同じ中身を入れておく */
  log?: Omit<GrowthLog, "photos">;
  photos: JobPhoto[];
  /** 残した記録を直して、写真を足す時だけ（v3.29〜）。id は直す記録、drop は外す写真の印、kept は残っている写真（送っている間に見せる分） */
  edit?: { id: string; drop: string[]; kept: WorkPhoto[] };
  createdAt: number;
  /** もう送り終わった（一覧に出てくるまで控えておく） */
  sent?: boolean;
  sentAt?: number;
  /** 送り直してもだめな理由 */
  bad?: string;
}

const db = new Dexie("family-app") as Dexie & { kv: Table<{ id: string; value: unknown }, string>; jobs: Table<Job, string> };
db.version(1).stores({ kv: "id", jobs: "id, createdAt" });
export const localDb = db;

const PHOTOS = "family-photos";
/** 「記録/何枚目~印」は、何枚目かを見ない（足し引きで変わる） */
export const photoKey = (ref: string): string => ref.replace(/\/\d+~/, "~");
const keyOf = (ref: string): string => `/photo-cache/${photoKey(ref)}`;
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
export const kvIds = async (head: string): Promise<string[]> => (await db.kv.where("id").startsWith(head).primaryKeys().catch((): string[] => []));
export const dropKv = async (ids: string[]): Promise<void> => {
  await db.kv.bulkDelete(ids).catch((e: unknown) => console.error(e));
};
export const setKv = async (id: string, value: unknown): Promise<void> => {
  await db.kv.put({ id, value }).catch((e: unknown) => console.error(e));
};

export const wipe = async (): Promise<void> => {
  await Promise.all([db.kv.clear(), db.jobs.clear()]).catch((e: unknown) => console.error(e));
  if (typeof caches !== "undefined") await caches.delete(PHOTOS).catch(() => undefined);
};
