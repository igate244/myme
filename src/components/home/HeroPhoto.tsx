// src/components/home/HeroPhoto.tsx — ホームの上いっぱいの写真
//
// まず一覧用の小さい写真（360px）を出し、あとから大きい写真に差しかえる。大きい写真はドライブにつながっているときだけ裏で読み、
// 長い辺1080pxにして1枚だけ端末に控える（次に開いたときはつながっていなくても、はっきり出る）。ここから「つなぐ」は聞かない。
import React, { useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { isVideo, splitPhoto } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { shrinkImage } from "../../utils/image";
import { thumbUrl } from "../hibi/photoThumbs";
import { isPending, resolveRef } from "../hibi/uploadQueue";

const CACHE = "mymephoto-home"; // 「myme-」で始めると、版が上がるたびに sw が消す
const keyOf = (id: string): string => `https://myme-home.invalid/${encodeURIComponent(id)}`;
let last: { id: string; url: string } | null = null;
const show = (id: string, blob: Blob): string => {
  if (last) URL.revokeObjectURL(last.url);
  last = { id, url: URL.createObjectURL(blob) };
  return last.url;
};

/** 大きい写真のアドレス。今は出せないとき（動画・まだ上がっていない・ドライブにつながっていない）は null */
const sharpUrl = async (rawRef: string): Promise<string | null> => {
  const ref = resolveRef(rawRef);
  if (isPending(ref) || isVideo(ref)) return null;
  const id = splitPhoto(ref).full;
  if (last?.id === id) return last.url;
  const cache = "caches" in window ? await caches.open(CACHE).catch(() => null) : null;
  const kept = await cache?.match(keyOf(id));
  if (kept) return show(id, await kept.blob());
  if (!driveService.isSignedIn) return null;
  const small = await shrinkImage(await driveService.photoBlob(id), 1080, 0.82);
  if (cache) {
    // 控えるのは1枚だけ（毎日変わるので、貯めない）
    try {
      await Promise.all((await cache.keys()).map((k) => cache.delete(k)));
      await cache.put(keyOf(id), new Response(small, { headers: { "Content-Type": "image/jpeg" } }));
    } catch {
      /* 控えられなくても出せる */
    }
  }
  return show(id, small);
};

const HeroPhoto: React.FC<{ refs: string[]; onNone: () => void }> = ({ refs, onNone }) => {
  const store = useLifeStore();
  const [n, setN] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const ref = refs[n];

  useEffect(() => {
    let off = false;
    let sharp = false;
    setUrl(null);
    const better = (): void => {
      if (sharp) return;
      sharpUrl(ref).then(
        (u) => {
          if (off || !u) return;
          sharp = true;
          setUrl(u);
        },
        (e: unknown) => console.error(e),
      );
    };
    thumbUrl(store, ref).then(
      (u) => {
        if (off) return;
        if (!sharp) setUrl(u);
        better();
      },
      () => {
        if (off || sharp) return;
        if (n + 1 < refs.length) setN(n + 1);
        else onNone();
      },
    );
    // 開いたあとにドライブへつながったら、そこで差しかえる
    const stop = driveService.subscribe(() => {
      if (!off && driveService.isSignedIn) better();
    });
    return () => {
      off = true;
      stop();
    };
  }, [ref, store]);

  return (
    <>
      {url && <img src={url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 35%" }} />}
      {/* 写真の上の字が読めるように、上と下だけ暗くする（グラデーションを使うのはここだけ） */}
      <div aria-hidden style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(20,19,15,0.66), rgba(20,19,15,0.12) 40%, rgba(20,19,15,0.55) 64%, rgba(20,19,15,0.9))" }} />
    </>
  );
};

export default HeroPhoto;
