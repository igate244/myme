// src/components/kiroku/mymePhotos.ts — 子どもの作品の写真の読み方（MYME の側。ドライブの「MYME 作品」から）
//
// 小さい写真は一度見たら端末に控えるので、次からはドライブにつながっていなくても出る。
// クラウド（Firestore）には置かない（写真の置き場所はぜんぶドライブに、と本人。2026-12-29）。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { driveViewUrl, type WorkPhoto } from "../../domain/growth";
import { splitPhoto } from "../../domain/photos";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { smallOf } from "../../utils/image";
import type { PhotoSource, VideoSource } from "../growth/growthParts";
import { isPending, pendingBlob, pendingMovie, pendingPoster, resolveRef } from "../hibi/uploadQueue";

export interface MymePhotos extends PhotoSource {
  /** ドライブにつながっていなくて、出せなかった写真がある */
  needsLink: boolean;
  /** 押した操作の中で呼ぶ */
  link: () => void;
  /** ドライブの画面で開くアドレス（まだ上がっていなければ null） */
  driveUrl: (ref: string) => string | null;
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
      return await driveService.keepThumb(key, small ? blob : (await smallOf(blob, 800)).small);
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

  const driveUrl = useCallback((raw: string): string | null => {
    const ref = resolveRef(raw);
    return isPending(ref) ? null : driveViewUrl(splitPhoto(ref).full);
  }, []);
  const video = useCallback(async (raw: string): Promise<VideoSource> => {
    const ref = resolveRef(raw);
    const here = isPending(ref) ? await pendingMovie(ref) : null;
    if (here?.blob) return { blob: here.blob };
    if (isPending(ref) && !here) throw new Error("ほかの端末で、まだ上がっていない動画");
    const id = here?.from ?? splitPhoto(ref).full;
    if (!driveService.isSignedIn) await driveService.signIn();
    const { size } = await driveService.sizeAndType(id);
    return { feed: { size, part: 8 * 1024 * 1024, ask: (from, to) => driveService.askRange(id, from, to) }, elsewhere: driveViewUrl(id) };
  }, []);
  /** 付けたばかりで絵がまだ上がっていなくても、もとからドライブにある動画なら開ける */
  const outside = useCallback(
    async (p: WorkPhoto): Promise<string | null> => {
      const from = p.linked && isPending(resolveRef(p.ref)) ? (await pendingMovie(resolveRef(p.ref)))?.from : undefined;
      return from ? driveViewUrl(from) : driveUrl(p.ref);
    },
    [driveUrl],
  );
  const why = useCallback((e: unknown): string => (e instanceof DriveAuthError ? "ドライブに\nつなぐと見える" : e instanceof Error && /ほかの端末/.test(e.message) ? "入れた端末で\n上げている途中" : "写真"), []);
  const link = useCallback(() => void driveService.signIn().catch((e: unknown) => console.error(e)), []);
  return useMemo(() => ({ thumb, full, video, outside, closed: "ドライブに上げている途中だよ", why, version, needsLink, link, driveUrl }), [thumb, full, video, outside, why, version, needsLink, link, driveUrl]);
};
