// src/components/hibi/DiaryPhoto.tsx — ドライブに置いた日記の写真を1枚出す
// 一覧では小さい写真（端末にも控える）を出し、押したときだけ大きい写真を読む。
import React, { useEffect, useRef, useState } from "react";
import { splitPhoto } from "../../domain/photos";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { SURFACE_2, TEXT_MUTED, ACCENT } from "../uiStyles";

const DiaryPhoto: React.FC<{ fileId: string; size?: number; onOpen?: (url: string) => void }> = ({ fileId, size = 96, onOpen }) => {
  const { full, thumb } = splitPhoto(fileId);
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"wait" | "loading" | "auth" | "error" | "ok">("wait");
  const [opening, setOpening] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  const load = (): void => {
    setState("loading");
    driveService
      .photoUrl(thumb ?? full, Boolean(thumb))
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

  const open = (): void => {
    if (!onOpen) return;
    if (!thumb && url) {
      onOpen(url);
      return;
    }
    setOpening(true);
    driveService
      .photoUrl(full)
      .then(onOpen, () => url && onOpen(url))
      .finally(() => setOpening(false));
  };

  const box: React.CSSProperties = { width: size, height: size, borderRadius: 10, background: SURFACE_2, flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "none", padding: 0, position: "relative" };
  return (
    <span ref={ref} style={{ display: "inline-flex" }}>
      {state === "ok" && url ? (
        <button type="button" onClick={open} style={box}>
          <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: opening ? 0.5 : 1 }} />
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

export default DiaryPhoto;
