// src/components/home/HomePhotoSheet.tsx — ホームの写真を選ぶ・見せる位置を決める。ホームの写真を押すと開く
import React, { useEffect, useRef, useState } from "react";
import { dragPosition, FIRST_POSITION, type HomePhoto } from "../../domain/homePhoto";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { splitPhoto } from "../../domain/photos";
import { useBackClose } from "../../hooks/useBackClose";
import { driveService } from "../../infrastructure/GoogleDriveService";
import PhotoGalleryPage from "../hibi/PhotoGalleryPage";
import { isPending, pendingBlob, resolveRef } from "../hibi/uploadQueue";
import { BG_COLOR, errorTextStyle, LINE_2, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, TEXT_MUTED } from "../uiStyles";
import { HERO_HEIGHT, scrim } from "./parts";
import { makeHomePhoto, saveHomePhoto } from "./useHomePhoto";

/** 日記の写真の、大きいほう。ドライブが切れていたら、押した流れのままつなぎ直す */
const diaryPhoto = async (rawRef: string): Promise<Blob> => {
  const ref = resolveRef(rawRef);
  if (isPending(ref)) {
    const blob = await pendingBlob(ref);
    if (blob) return blob;
    throw new Error("まだ上がっていない写真が見つかりませんでした");
  }
  if (!driveService.isSignedIn) await driveService.signIn();
  return driveService.photoBlob(splitPhoto(ref).full);
};

const HomePhotoSheet: React.FC<{ photo: HomePhoto | null; url: string | null; onClose: () => void }> = ({ photo, url, onClose }) => {
  const store = useLifeStore();
  const file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ blob: Blob; url: string } | null>(null);
  const [at, setAt] = useState({ x: photo?.x ?? FIRST_POSITION.x, y: photo?.y ?? FIRST_POSITION.y });
  const [grid, setGrid] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useBackClose(true, onClose);
  useBackClose(grid, () => setGrid(false));
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked.url)), [picked]);

  const src = picked?.url ?? url;
  const moved = Boolean(photo) && (at.x !== photo?.x || at.y !== photo?.y);

  const pick = async (get: () => Promise<Blob>, failed: string): Promise<void> => {
    setError(null);
    setBusy("写真を読んでいる…");
    try {
      const blob = await makeHomePhoto(await get());
      setSize(null);
      setPicked({ blob, url: URL.createObjectURL(blob) });
      setAt(FIRST_POSITION);
    } catch (e) {
      console.error(e);
      setError(failed);
    } finally {
      setBusy(null);
    }
  };
  const save = async (): Promise<void> => {
    setError(null);
    setBusy("入れている…");
    try {
      await saveHomePhoto(store, photo, at, picked?.blob ?? null);
      onClose();
    } catch (e) {
      console.error(e);
      setError("保存できなかった。もう一度押してみて");
      setBusy(null);
    }
  };
  const remove = (): void => {
    void store.saveHomePhoto(null).then(onClose, () => setError("外せなかった。もう一度押してみて"));
  };

  if (grid) {
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 1100, overflowY: "auto", background: BG_COLOR }}>
        <PhotoGalleryPage
          title="写真を選ぶ"
          backLabel="もどる"
          onBack={() => setGrid(false)}
          onPick={(ref) => {
            setGrid(false);
            void pick(() => diaryPhoto(ref), "この写真は読めなかった。ドライブにつないで、もう一度選んでみて");
          }}
        />
      </div>
    );
  }
  const second: React.CSSProperties = { ...secondaryButtonStyle, flex: 1, padding: "11px 6px", fontSize: "0.86rem", whiteSpace: "nowrap" };
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div role="dialog" aria-label="ホームの写真" style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>ホームの写真</h3>
        {src ? (
          <>
            <div
              ref={box}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                drag.current = { px: e.clientX, py: e.clientY, ...at };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                const b = box.current?.getBoundingClientRect();
                if (d && b && size) setAt(dragPosition(d, e.clientX - d.px, e.clientY - d.py, b, size));
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              style={{ position: "relative", height: HERO_HEIGHT, margin: "0 -16px", overflow: "hidden", touchAction: "none", cursor: "grab" }}
            >
              <img
                src={src}
                alt="選んだ写真"
                draggable={false}
                onLoad={(e: React.SyntheticEvent<HTMLImageElement>) => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: `${at.x}% ${at.y}%`, userSelect: "none" }}
              />
              <div aria-hidden style={{ position: "absolute", inset: 0, background: scrim, pointerEvents: "none" }} />
            </div>
            <p style={{ margin: "8px 0 14px", fontSize: "0.8rem", color: TEXT_MUTED }}>写真を指で動かすと、見せる所を変えられる</p>
          </>
        ) : (
          <p style={{ margin: "0 0 14px", fontSize: "0.86rem", color: TEXT_MUTED }}>選んだ1枚が、いつもホームの上に出る</p>
        )}
        {error && <p style={errorTextStyle}>{error}</p>}
        {(picked || moved) && (
          <button type="button" disabled={busy !== null} onClick={() => void save()} style={{ ...primaryButtonStyle, marginBottom: 10 }}>
            {busy ?? (picked ? "この写真にする" : "この位置にする")}
          </button>
        )}
        {busy && !(picked || moved) && <p role="status" style={{ margin: "0 0 10px", fontSize: "0.86rem", color: TEXT_MUTED }}>{busy}</p>}
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" disabled={busy !== null} onClick={() => file.current?.click()} style={second}>
            スマホの写真から
          </button>
          <button type="button" disabled={busy !== null} onClick={() => setGrid(true)} style={second}>
            日記の写真から
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, borderTop: `1px solid ${LINE_2}`, paddingTop: 6 }}>
          {photo ? (
            <button type="button" disabled={busy !== null} onClick={remove} style={{ background: "transparent", border: "none", padding: "8px 4px", fontSize: "0.82rem", color: TEXT_MUTED }}>
              写真を外す
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={onClose} style={{ background: "transparent", border: "none", padding: "8px 4px", fontSize: "0.82rem", color: TEXT_MUTED }}>
            閉じる
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void pick(async () => f, "この写真は読めなかった。別の写真で試してみて");
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
};

export default HomePhotoSheet;
