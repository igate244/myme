// src/components/hibi/DiaryPhoto.tsx — ドライブに置いた日記の写真を1枚出す
import React, { useEffect, useState } from "react";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { SURFACE_2, TEXT_MUTED, ACCENT } from "../uiStyles";

const DiaryPhoto: React.FC<{ fileId: string; size?: number; onOpen?: (url: string) => void }> = ({ fileId, size = 96, onOpen }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "auth" | "error" | "ok">("loading");

  const load = (): void => {
    setState("loading");
    driveService
      .photoUrl(fileId)
      .then((u) => {
        setUrl(u);
        setState("ok");
      })
      .catch((e: unknown) => setState(e instanceof DriveAuthError ? "auth" : "error"));
  };

  useEffect(load, [fileId]);

  const box: React.CSSProperties = { width: size, height: size, borderRadius: 10, background: SURFACE_2, flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "none", padding: 0 };
  if (state === "ok" && url)
    return (
      <button type="button" onClick={() => onOpen?.(url)} style={box}>
        <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </button>
    );
  if (state === "auth")
    return (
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
    );
  return <span style={{ ...box, color: TEXT_MUTED, fontSize: "0.68rem" }}>{state === "loading" ? "…" : "読めない"}</span>;
};

export default DiaryPhoto;
