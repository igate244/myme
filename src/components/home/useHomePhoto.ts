// src/components/home/useHomePhoto.ts — ホームの写真を読む・しまう
//
// 端末に1枚控えて（Cache Storage）、毎回そこから出す。電波にもドライブにも頼らない。控えが無い端末では、クラウドの1枚を読んで控える。
import { useEffect, useState } from "react";
import type { LifeStore } from "../../domain/LifeStore";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { HOME_PHOTO_DOC, homePhotoScale, normalizeHomePhoto, type HomePhoto } from "../../domain/homePhoto";
import { homePhotoQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { newId } from "../../utils/id";
import { blobToDataUrl } from "../hibi/photoThumbs";

const CACHE = "mymephoto-home"; // 「myme-」で始めると、版が上がるたびに sw が消す
const META = "myme.homePhoto";
const keyOf = (id: string): string => `https://myme-home.invalid/${encodeURIComponent(id)}`;

/** 開いている間に覚えておく1枚 */
let held: { id: string; url: string; blob: Blob } | null = null;
const hold = (id: string, blob: Blob): string => {
  if (held?.id === id) return held.url;
  if (held) URL.revokeObjectURL(held.url);
  held = { id, blob, url: URL.createObjectURL(blob) };
  return held.url;
};

const openCache = async (): Promise<Cache | null> => ("caches" in window ? caches.open(CACHE).catch(() => null) : null);
const keep = async (id: string, blob: Blob): Promise<void> => {
  const cache = await openCache();
  if (!cache) return;
  try {
    await cache.put(keyOf(id), new Response(blob, { headers: { "Content-Type": "image/jpeg" } }));
    await Promise.all((await cache.keys()).filter((k) => k.url !== keyOf(id)).map((k) => cache.delete(k)));
  } catch {
    /* 控えられなくても、次はクラウドから読める */
  }
};

/** 設定を読み終わる前から出せるように、どの写真かの印は端末にも控える */
const readMeta = (): HomePhoto | null => {
  try {
    return normalizeHomePhoto(JSON.parse(localStorage.getItem(META) ?? "null"));
  } catch {
    return null;
  }
};
const keepMeta = (photo: HomePhoto | null): void => {
  try {
    if (photo) localStorage.setItem(META, JSON.stringify(photo));
    else localStorage.removeItem(META);
  } catch {
    /* 控えられなくても出せる */
  }
};

const load = async (store: LifeStore, id: string): Promise<string | null> => {
  if (held?.id === id) return held.url;
  const kept = await (await openCache())?.match(keyOf(id));
  if (kept) return hold(id, await kept.blob());
  const data = await store.getPhotoThumb(HOME_PHOTO_DOC);
  if (!data) return null;
  const blob = await (await fetch(data)).blob();
  await keep(id, blob);
  return hold(id, blob);
};

export const useHomePhoto = (): { photo: HomePhoto | null; url: string | null; loaded: boolean } => {
  const store = useLifeStore();
  const live = useLive(homePhotoQ);
  const [first] = useState(readMeta);
  const photo = live.data === undefined ? first : live.data;
  const id = photo?.id ?? "";
  const [got, setGot] = useState<{ id: string; url: string | null }>(() => (held ? { id: held.id, url: held.url } : { id: "", url: null }));

  useEffect(() => {
    if (live.data !== undefined) keepMeta(live.data);
  }, [live.data]);
  useEffect(() => {
    if (!id) return;
    let off = false;
    const read = (): void => {
      load(store, id).then(
        (url) => !off && setGot({ id, url }),
        (e: unknown) => console.error(e),
      );
    };
    read();
    // 電波が無くて読めなかったときは、つながったら読む
    window.addEventListener("online", read);
    return () => {
      off = true;
      window.removeEventListener("online", read);
    };
  }, [id, store]);
  return { photo, url: got.id === id ? got.url : null, loaded: live.data !== undefined };
};

/** 1つの文書は1MBまで。文字に直すと4/3になるので、写真は約700KBまで */
const MAX_BYTES = 700_000;

/** 選んだ写真を、ホームに出す大きさにする */
export const makeHomePhoto = async (source: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(source);
  try {
    let scale = homePhotoScale(bitmap);
    for (;;) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("写真を読めませんでした");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.92, 0.86, 0.8, 0.74]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob) throw new Error("写真を読めませんでした");
        if (blob.size <= MAX_BYTES) return blob;
      }
      scale *= 0.85; // とても細かい写真だけ、少し小さくしてやり直す
    }
  } finally {
    bitmap.close();
  }
};

/** 写真を決める。blob が無ければ、見せる位置だけ直す */
export const saveHomePhoto = async (store: LifeStore, now: HomePhoto | null, position: { x: number; y: number }, blob: Blob | null): Promise<void> => {
  const next: HomePhoto = { id: blob || !now ? newId() : now.id, x: Math.round(position.x * 10) / 10, y: Math.round(position.y * 10) / 10 };
  if (blob) {
    hold(next.id, blob);
    await keep(next.id, blob);
    // 写真を先に置いてから、印を書く（ほかの端末が、印だけ新しくて前の写真を控えてしまわないように）
    await store.savePhotoThumb(HOME_PHOTO_DOC, await blobToDataUrl(blob));
  }
  await store.saveHomePhoto(next);
};
