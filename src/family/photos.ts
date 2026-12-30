// src/family/photos.ts — 作品の写真・動画の読み方（家族用アプリ）。サーバーに「どの作品の何枚目か」だけを頼む
import { useMemo, useRef } from "react";
import { driveViewUrl } from "../domain/growth";
import type { PhotoSource, VideoSource } from "../components/growth/growthParts";
import { ApiError, askFor, getBlob, getJson } from "./api";
import { keepPhoto, keptPhoto, localDb } from "./local";

const jobPhoto = async (ref: string, small: boolean): Promise<Blob> => {
  const [id, n] = ref.slice("job:".length).split("/");
  const p = (await localDb.jobs.get(id))?.photos[Number(n)];
  if (!p) throw new Error("写真が見つかりません");
  return (small && p.small) || p.full;
};

/** 動画。サーバーが、撮った場所などを外しながら少しずつ渡す */
const video = async (ref: string): Promise<VideoSource> => {
  if (ref.startsWith("job:")) return { blob: await jobPhoto(ref, false) };
  const { size } = await getJson<{ size: number }>(`photo/${ref}/i`);
  return { feed: { size, part: 4 * 1024 * 1024, ask: (from, to) => askFor(`photo/${ref}/v?from=${from}&to=${to}`) } };
};

/** 空の枠のままにしないで、なぜ出ないかを出す */
const why = (e: unknown): string => {
  if (e instanceof ApiError && e.status === 0) return "電波が無くて\n読めない";
  if (e instanceof ApiError && e.code === "closed") return "写真の用意が\nまだ";
  if (e instanceof ApiError && e.code === "cannot-clean") return "撮った場所の情報を外せない形の動画だから、ここでは出せないよ";
  return "写真を\n読めなかった";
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
      why,
      never: (e) => e instanceof ApiError && e.code === "cannot-clean",
      video,
      // ドライブで開く動画：見る許しが付いている時だけ、サーバーが id をくれる
      outside: (p) => (p.drive ? driveViewUrl(p.drive) : null),
      closed: "この動画は、まだ見られないよ",
      closedHint: "見る許可が付くと、ここから開ける。sukulogに呼んでくれた人に聞いてみてね",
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
