// src/family/photos.ts — 作品の写真の読み方（家族用アプリ）。サーバーに「どの作品の何枚目か」だけを頼む
import { useMemo, useRef } from "react";
import type { PhotoSource } from "../components/growth/growthParts";
import { getBlob } from "./api";
import { keepPhoto, keptPhoto, localDb } from "./local";

const jobPhoto = async (ref: string, small: boolean): Promise<Blob> => {
  const [id, n] = ref.slice("job:".length).split("/");
  const p = (await localDb.jobs.get(id))?.photos[Number(n)];
  if (!p) throw new Error("写真が見つかりません");
  return (small && p.small) || p.full;
};

/** version が増えたら、読めなかった写真をもう一度読む */
export const useFamilyPhotos = (version: number): PhotoSource => {
  const small = useRef(new Map<string, Promise<string>>());
  const big = useRef(new Map<string, Promise<string>>());
  return useMemo(() => {
    const once = (box: Map<string, Promise<string>>, ref: string, read: () => Promise<Blob>): Promise<string> => {
      const known = box.get(ref);
      if (known) return known;
      const p = read().then((b) => URL.createObjectURL(b));
      box.set(ref, p);
      p.catch(() => box.delete(ref)); // 失敗は覚えない
      return p;
    };
    return {
      version,
      thumb: (ref) =>
        once(small.current, ref, async () => {
          if (ref.startsWith("job:")) return jobPhoto(ref, true);
          const kept = await keptPhoto(ref);
          if (kept) return kept;
          const blob = await getBlob(`photo/${ref}/s`);
          void keepPhoto(ref, blob);
          return blob;
        }),
      full: (ref) => once(big.current, ref, () => (ref.startsWith("job:") ? jobPhoto(ref, false) : getBlob(`photo/${ref}/l`))),
    };
  }, [version]);
};
