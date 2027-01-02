// src/family/photos.ts — 作品の写真・動画の読み方（家族用アプリ）。サーバーに「どの作品の何枚目か」だけを頼む
import { useMemo, useRef } from "react";
import { driveViewUrl } from "../domain/growth";
import type { PhotoSource, VideoSource } from "../components/growth/growthParts";
import { ApiError, askFor, getBlob, getJson } from "./api";
import { keepPhoto, keptPhoto, photoKey } from "./local";
import { NotYet, atHand, blobOf } from "./stage";

/** サーバーへの頼み方。「記録/何枚目~印」の印を付けて、その写真だけをもらう */
const ask = (ref: string, what: string, more = ""): string => {
  const [at, k] = ref.split("~");
  const q = [k && `k=${k}`, more].filter(Boolean).join("&");
  return `photo/${at}/${what}${q ? `?${q}` : ""}`;
};

/** 動画。サーバーが、撮った場所などを外しながら少しずつ渡す */
const video = async (ref: string): Promise<VideoSource> => {
  if (atHand(ref)) return { blob: await blobOf(ref, false) };
  const { size } = await getJson<{ size: number }>(ask(ref, "i"));
  return { feed: { size, part: 4 * 1024 * 1024, ask: (from, to) => askFor(ask(ref, "v", `from=${from}&to=${to}`)) } };
};

/** 空の枠のままにしないで、なぜ出ないかを出す */
const why = (e: unknown): string => {
  if (e instanceof NotYet) return "届いたら\n見られるよ";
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
      const key = photoKey(ref);
      const known = box.get(key);
      if (known) return known;
      const p = read().then((b) => URL.createObjectURL(b));
      box.set(key, p);
      p.catch(() => box.delete(key)); // 失敗は覚えない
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
          if (atHand(ref)) return blobOf(ref, true);
          const kept = await keptPhoto(ref);
          if (kept) return kept;
          const blob = await getBlob(ask(ref, "s"));
          void keepPhoto(ref, blob);
          return blob;
        }),
      full: (ref) => once(big.current, ref, () => (atHand(ref) ? blobOf(ref, false) : getBlob(ask(ref, "l")))),
    };
  }, [version]);
};
