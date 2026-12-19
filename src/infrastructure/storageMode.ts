// src/infrastructure/storageMode.ts — 記録の保存先（この端末 / クラウド）の切り替え
//
// 2026-12-19〜：記録を Firestore（クラウド）に移せるようにした。
// 移したかどうかは端末ごとに localStorage（myme.storage）で覚える。移したあとも端末内 DB は消さずに残す。
import type { LifeStore } from "../domain/LifeStore";
import { DexieLifeStore } from "./DexieLifeStore";
import { FirestoreLifeStore } from "./FirestoreLifeStore";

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

export const localStore = new DexieLifeStore();
export const cloudStore = new FirestoreLifeStore();

/** 画面からは 1 つの窓口に見せて、中身は保存先に応じて振り分ける（切り替えたら開き直す） */
export const createAppStore = (): LifeStore => {
  const target: LifeStore = getStorageMode() === "cloud" ? cloudStore : localStore;
  return target;
};
