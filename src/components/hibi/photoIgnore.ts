// src/components/hibi/photoIgnore.ts — 本人が日記から外した写真の控え（端末の localStorage）
// 外した写真もドライブには残るので、「日記に出ていない写真」（UnlinkedPhotos）として出し直さないように覚えておく。2026-12-26
import { driveIdsOf } from "../../domain/photos";
import { isPending, resolveRefs } from "./uploadQueue";

const KEY = "myme.photoIgnore";
export const ignoredIds = (): Set<string> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
};

export const ignorePhotos = (refs: string[]): void => {
  const ids = resolveRefs(refs).filter((r) => !isPending(r)).flatMap(driveIdsOf);
  if (ids.length === 0) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...ignoredIds(), ...ids])]));
  } catch {
    /* 控えられなくても、もう一度聞かれるだけ */
  }
};

/** 前はあって、保存した日記には無い写真を控える */
export const ignoreRemoved = (before: string[], after: string[]): void => {
  const kept = new Set(resolveRefs(after));
  ignorePhotos(resolveRefs(before).filter((r) => !kept.has(r)));
};
