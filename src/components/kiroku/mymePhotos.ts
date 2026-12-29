// src/components/kiroku/mymePhotos.ts — 子どもの作品の写真の読み方（MYME の側。ドライブの「MYME 作品」から）
//
// 小さい写真は一度見たら端末に控えるので、次からはドライブにつながっていなくても出る。
// クラウド（Firestore）には置かない（写真の置き場所はぜんぶドライブに、と本人。2026-12-29）。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { splitPhoto } from "../../domain/photos";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { shrinkImage } from "../../utils/image";
import type { PhotoSource } from "../growth/growthParts";
import { isPending, pendingBlob, pendingPoster, resolveRef } from "../hibi/uploadQueue";

export interface MymePhotos extends PhotoSource {
  /** ドライブにつながっていなくて、出せなかった写真がある */
  needsLink: boolean;
  /** 押した操作の中で呼ぶ */
  link: () => void;
}

export const useMymePhotos = (): MymePhotos => {
  const [needsLink, setNeedsLink] = useState(false);
  const [version, setVersion] = useState(0);
  const missed = useRef(false);

  useEffect(
    () =>
      driveService.subscribe(() => {
        if (!driveService.isSignedIn || !missed.current) return;
        missed.current = false;
        setNeedsLink(false);
        setVersion((v) => v + 1);
      }),
    [],
  );

  const thumb = useCallback(async (raw: string): Promise<string> => {
    const ref = resolveRef(raw);
    const { full, thumb: small } = splitPhoto(ref);
    const key = small ?? `${full}#t`;
    const kept = await driveService.cachedThumb(key);
    if (kept) return kept;
    if (isPending(ref)) {
      const poster = await pendingPoster(ref);
      if (!poster) throw new Error("ほかの端末で、まだ上がっていない写真");
      return driveService.keepThumb(key, poster);
    }
    try {
      const blob = await driveService.photoBlob(small ?? full);
      return await driveService.keepThumb(key, small ? blob : await shrinkImage(blob, 800, 0.78));
    } catch (e) {
      if (e instanceof DriveAuthError) {
        missed.current = true;
        setNeedsLink(true);
      }
      throw e;
    }
  }, []);

  const full = useCallback(async (raw: string): Promise<string> => {
    const ref = resolveRef(raw);
    if (isPending(ref)) {
      const blob = await pendingBlob(ref);
      if (!blob) throw new Error("ほかの端末で、まだ上がっていない写真");
      return URL.createObjectURL(blob);
    }
    if (!driveService.isSignedIn) await driveService.signIn();
    return driveService.photoUrl(splitPhoto(ref).full);
  }, []);

  const link = useCallback(() => void driveService.signIn().catch((e: unknown) => console.error(e)), []);
  return useMemo(() => ({ thumb, full, version, needsLink, link }), [thumb, full, version, needsLink, link]);
};
