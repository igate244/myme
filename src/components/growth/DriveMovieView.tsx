// src/components/growth/DriveMovieView.tsx — ドライブで開く動画（2026-12-30 本人が「ドライブで開く」を選んだ）。押すとドライブで再生する
import React, { useEffect, useState } from "react";
import type { WorkPhoto } from "../../domain/growth";
import PlayMark from "./PlayMark";
import WorkThumb from "./WorkThumb";
import { usePhotoSource } from "./growthParts";
import { LIT_TEXT, TEXT_MAIN, TEXT_SUB, lit } from "../uiStyles";

const DriveMovieView: React.FC<{ photo: WorkPhoto }> = ({ photo }) => {
  const source = usePhotoSource();
  /** 開くアドレス。まだ分からなければ undefined、開けなければ null */
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    Promise.resolve(source.outside?.(photo) ?? null).then((u) => alive && setUrl(u), () => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [source, photo]);
  return (
    <span style={{ position: "relative", display: "block", width: "100%", height: "100%" }}>
      <WorkThumb photo={photo.ref} fit="contain" style={{ background: "transparent", opacity: url === null ? 0.22 : 1 }} />
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="動画をドライブで再生する" style={{ position: "absolute", inset: 0, display: "block", textDecoration: "none" }}>
          <PlayMark size={64} />
          <span style={{ position: "absolute", left: 0, right: 0, bottom: 14, display: "flex", justifyContent: "center" }}>
            <span style={{ ...lit, color: LIT_TEXT, borderRadius: 999, padding: "8px 18px", fontSize: "0.86rem", fontWeight: 600 }}>ドライブで再生 ↗</span>
          </span>
        </a>
      )}
      {url === null && (
        <span role="status" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontSize: "0.92rem", lineHeight: 1.7, color: TEXT_MAIN }}>
          <span>
            {source.closed ?? "まだドライブで開けない動画だよ"}
            {source.closedHint && <span style={{ display: "block", marginTop: 6, fontSize: "0.82rem", color: TEXT_SUB }}>{source.closedHint}</span>}
          </span>
        </span>
      )}
    </span>
  );
};

export default DriveMovieView;
