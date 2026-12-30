// src/components/growth/WorkThumb.tsx — 作品の写真を1枚。画面に近づいたら小さい写真を読む
import React, { useEffect, useRef, useState } from "react";
import PlayMark from "./PlayMark";
import { usePhotoSource } from "./growthParts";
import { SURFACE_2, TEXT_MUTED } from "../uiStyles";

const WorkThumb: React.FC<{ photo: string; fit?: "cover" | "contain"; /** はみ出す分は下を切る */ top?: boolean; alt?: string; /** 動画の印を付ける */ movie?: boolean; style?: React.CSSProperties }> = ({ photo, fit = "cover", top, alt = "", movie, style }) => {
  const source = usePhotoSource();
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((list) => {
      if (!list.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setNear(true);
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    setFailed(null);
    source.thumb(photo).then(
      (u) => alive && setUrl(u),
      (e: unknown) => alive && setFailed(source.why?.(e) ?? "写真"),
    );
    return () => {
      alive = false;
    };
    // source.version が増えたら（ドライブにつながったら）読み直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, photo, source.version]);

  return (
    <span ref={box} style={{ display: "block", position: "relative", width: "100%", height: "100%", overflow: "hidden", background: SURFACE_2, ...style }}>
      {url ? (
        <img src={url} alt={alt} draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, objectPosition: top ? "top" : "center", display: "block" }} />
      ) : (
        failed && <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 4, lineHeight: 1.5, whiteSpace: "pre-line", fontSize: "0.66rem", color: TEXT_MUTED }}>{failed}</span>
      )}
      {movie && <PlayMark />}
    </span>
  );
};

export default WorkThumb;
