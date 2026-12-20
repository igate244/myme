// src/components/hibi/DiaryPhoto.tsx — ドライブに置いた日記の写真を1枚出す
// 一覧では小さい写真（端末の控え → クラウド → ドライブの順に探す。photoThumbs.ts）を出し、押したときだけ大きい写真を読む。
import React, { useEffect, useRef, useState } from "react";
import { isVideo, splitPhoto, videoViewUrl } from "../../domain/photos";
import { isPending, pendingKind, resolveRef } from "./uploadQueue";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { thumbUrl } from "./photoThumbs";
import { SURFACE_2, TEXT_MUTED, ACCENT } from "../uiStyles";

const DiaryPhoto: React.FC<{
  fileId: string;
  /** 数字はその大きさの正方形、"fill" は入れ物いっぱいの正方形（写真の一覧） */
  size?: number | "fill";
  onOpen?: (url: string) => void;
  /** 押したとき大きい写真を開く代わりにこれを呼ぶ */
  onTap?: () => void;
}> = ({ fileId, size = 96, onOpen, onTap }) => {
  const { full } = splitPhoto(resolveRef(fileId));
  const [pendingVideo, setPendingVideo] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"wait" | "loading" | "auth" | "error" | "ok">("wait");
  const [opening, setOpening] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const store = useLifeStore();

  useEffect(() => {
    if (isPending(fileId)) void pendingKind(fileId).then((k) => setPendingVideo(k === "video"));
  }, [fileId]);

  const load = (): void => {
    setState("loading");
    thumbUrl(store, fileId)
      .then((u) => {
        setUrl(u);
        setState("ok");
      })
      .catch((e: unknown) => setState(e instanceof DriveAuthError ? "auth" : "error"));
  };

  // 画面に入ってから読む（スクロールの先の写真まで一度に読まない）
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      load();
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        load();
      }
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [fileId]);

  const video = isVideo(resolveRef(fileId)) || pendingVideo;
  const waiting = isPending(resolveRef(fileId));

  const open = (): void => {
    if (onTap) {
      onTap();
      return;
    }
    if (waiting) return; // まだドライブに上がっていない
    // 動画はドライブの再生画面で開く（MYMEの中で全部読むと重いので）
    if (video) {
      window.open(videoViewUrl(resolveRef(fileId)), "_blank", "noopener");
      return;
    }
    if (!onOpen) return;
    setOpening(true);
    // 大きい写真はドライブから。連携が切れていたら、押した流れのまま（先に）つなぎ直してから読む
    (driveService.isSignedIn ? Promise.resolve() : driveService.signIn())
      .then(() => driveService.photoUrl(full))
      .then(onOpen, () => url && onOpen(url))
      .finally(() => setOpening(false));
  };

  const fill = size === "fill";
  const box: React.CSSProperties = { width: fill ? "100%" : size, height: fill ? "auto" : size, aspectRatio: "1", borderRadius: 10, background: SURFACE_2, flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "none", padding: 0, position: "relative" };
  return (
    <span ref={ref} style={{ display: fill ? "flex" : "inline-flex", width: fill ? "100%" : undefined }}>
      {state === "ok" && url ? (
        <button type="button" onClick={open} style={box}>
          <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: opening ? 0.5 : 1 }} />
          {video && <PlayMark />}
          {waiting && <WaitMark />}
        </button>
      ) : video ? (
        // 小さい絵がまだ無い動画も、押せば再生画面へ
        <button type="button" onClick={open} style={{ ...box, color: TEXT_MUTED, fontSize: "0.68rem" }}>
          {state === "loading" || state === "wait" ? "…" : <PlayMark />}
        </button>
      ) : state === "auth" ? (
        <button
          type="button"
          onClick={() => {
            void driveService.signIn().then(load, () => setState("auth"));
          }}
          style={{ ...box, color: ACCENT, fontSize: "0.68rem", lineHeight: 1.4, padding: 6 }}
        >
          ドライブに
          <br />
          つなぐ
        </button>
      ) : (
        <span style={{ ...box, color: TEXT_MUTED, fontSize: "0.68rem" }}>{state === "error" ? "読めない" : "…"}</span>
      )}
    </span>
  );
};

/** まだドライブに上がっていない印 */
const WaitMark: React.FC = () => (
  <span style={{ position: "absolute", left: 4, right: 4, bottom: 4, fontSize: "0.58rem", color: "#fff", background: "rgba(0,0,0,0.55)", borderRadius: 4, padding: "1px 0", textAlign: "center", pointerEvents: "none" }}>アップ待ち</span>
);

/** 動画の印（真ん中の▶） */
const PlayMark: React.FC = () => (
  <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
    <span style={{ width: 34, height: 34, borderRadius: 999, background: "rgba(0,0,0,0.55)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.9rem", paddingLeft: 2 }}>▶</span>
  </span>
);

export default DiaryPhoto;
