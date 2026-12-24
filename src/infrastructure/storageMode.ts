// src/infrastructure/storageMode.ts — 記録の保存先（この端末 / クラウド）の切り替え
//
// 2026-12-19〜：記録を Firestore（クラウド）に移せるようにした。
// 移したかどうかは端末ごとに localStorage（myme.storage）で覚える。移したあとも端末内 DB は消さずに残す。
import { CloudBackend } from "../store/cloudBackend";
import { LocalBackend } from "../store/localBackend";
import { RecordStore } from "../store/recordStore";

export type StorageMode = "local" | "cloud";

const KEY = "myme.storage";
const MIGRATED_AT_KEY = "myme.cloudMigratedAt";

export const getStorageMode = (): StorageMode => {
  try {
    return localStorage.getItem(KEY) === "cloud" ? "cloud" : "local";
  } catch {
    return "local";
  }
};

export const setStorageMode = (mode: StorageMode): void => {
  if (mode === "cloud") {
    localStorage.setItem(KEY, "cloud");
    localStorage.setItem(MIGRATED_AT_KEY, String(Date.now()));
  } else {
    localStorage.removeItem(KEY);
  }
};

export const getMigratedAt = (): number | null => {
  const n = Number(localStorage.getItem(MIGRATED_AT_KEY));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const cloudBackend = new CloudBackend();
export const localStore = new RecordStore(new LocalBackend());
export const cloudStore = new RecordStore(cloudBackend);

/** 今使っている方（切り替えたら開き直す） */
export const appStore = (): RecordStore => (getStorageMode() === "cloud" ? cloudStore : localStore);

/** 少し待っても届かず、あとで失敗した書き込みを画面に知らせる */
export const onLateWriteFailure = (fn: (error: unknown) => void): void => {
  cloudBackend.onLateFailure = fn;
};

/** これより長く裏にいたら、ほかの端末で変わっているかもしれないとみなす */
const AWAY_MS = 30_000;
let hiddenAt = 0;
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) cloudBackend.distrust();
  });
}
