// src/components/hibi/PhotoViewer.tsx — 写真を大きく見る。左右にスワイプで、その日記の前後の写真へ（動画は入れない：2026-12-21）
import React, { useEffect, useRef, useState } from "react";
import { splitPhoto } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { resolveRef } from "./uploadQueue";

const fullUrl = async (ref: string): Promise<string> => {
  if (!driveService.isSignedIn) await driveService.signIn();
  return driveService.photoUrl(splitPhoto(resolveRef(ref)).full);
};

const PhotoViewer: React.FC<{ refs: string[]; start: number; onClose: () => void }> = ({ refs, start, onClose }) => {
  const [i, setI] = useState(start);
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const touch = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  // 今の写真と、となりの写真を先に読んでおく
  useEffect(() => {
    for (const k of [i, i + 1, i - 1]) {
      if (k < 0 || k >= refs.length || urls[k] || failed[k]) continue;
      fullUrl(refs[k]).then(
        (u) => setUrls((cur) => ({ ...cur, [k]: u })),
        () => setFailed((cur) => ({ ...cur, [k]: true })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, refs]);

  const go = (d: number): void => setI((cur) => Math.min(refs.length - 1, Math.max(0, cur + d)));
  const side: React.CSSProperties = { position: "absolute", top: "50%", transform: "translateY(-50%)", background: "rgba(0,0,0,0.35)", border: "none", color: "#fff", fontSize: "1.6rem", width: 44, height: 64, borderRadius: 10 };

  return (
    <div
      onClick={() => {
        if (!moved.current) onClose();
      }}
      onTouchStart={(e) => {
        moved.current = false;
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const s = touch.current;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          moved.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
      style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,0.94)", display: "flex", alignItems: "center", justifyContent: "center", touchAction: "pan-y" }}
    >
      {urls[i] ? (
        <img src={urls[i]} alt="" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
      ) : (
        <span style={{ color: "#aaa", fontSize: "0.85rem" }}>{failed[i] ? "読めなかった" : "読み込み中…"}</span>
      )}
      {refs.length > 1 && (
        <>
          <span style={{ position: "absolute", top: "calc(14px + env(safe-area-inset-top))", left: 0, right: 0, textAlign: "center", color: "#ddd", fontSize: "0.85rem" }}>
            {i + 1} / {refs.length}
          </span>
          {i > 0 && (
            <button type="button" aria-label="前の写真" onClick={(e) => { e.stopPropagation(); go(-1); }} style={{ ...side, left: 8 }}>
              ‹
            </button>
          )}
          {i < refs.length - 1 && (
            <button type="button" aria-label="次の写真" onClick={(e) => { e.stopPropagation(); go(1); }} style={{ ...side, right: 8 }}>
              ›
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default PhotoViewer;
