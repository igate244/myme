// src/components/hibi/PhotoPager.tsx — 写真を大きく見る。左右にスワイプで、その日記の前後の写真へ（動画は入れない：2026-12-21）
// 見せ方だけ。写真の読み方は使う側が渡す（日記は PhotoViewer、子どもの成長は PhotoSource）
// ダブルタップ・2本指で拡大、拡大中はドラッグで動かす、下に引くと閉じる（2026-12-25、本人「普通の写真アプリみたいに」）。指の動きは usePhotoGestures
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { resetPageZoom } from "../../utils/pageZoom";
import type { Handoff } from "./photoHandoff";
import { usePhotoGestures } from "./usePhotoGestures";

/** 矢印のボタンはマウスのときだけ（スマホでは指で送れるし、端からのドラッグの邪魔になる） */
const hasMouse = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

const PhotoPager: React.FC<{ refs: string[]; start: number; thumb: (ref: string) => Promise<string>; full: (ref: string) => Promise<string>; /** 前の画面から、指ごと渡された */ from?: Handoff; onClose: () => void }> = ({ refs, start, thumb, full, from, onClose }) => {
  const [i, setI] = useState(start);
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const asked = useRef(new Set<number>());
  const [arrows] = useState(hasMouse);
  const [bare, setBare] = useState(false); // ボタンを隠して、写真だけ

  const load = (k: number): void => {
    if (k < 0 || k >= refs.length || asked.current.has(k)) return;
    asked.current.add(k);
    setFailed((cur) => ({ ...cur, [k]: false }));
    // 大きい写真が来るまで、一覧の小さい写真を広げて出しておく
    thumb(refs[k]).then((u) => setThumbs((cur) => ({ ...cur, [k]: u })), () => undefined);
    full(refs[k]).then(
      (u) => setUrls((cur) => ({ ...cur, [k]: u })),
      (e: unknown) => {
        console.error(e);
        asked.current.delete(k); // 行き来したとき・押したときにもう一度試せるように
        setFailed((cur) => ({ ...cur, [k]: true }));
      },
    );
  };
  // 今の写真と、となりの写真を先に読んでおく
  useEffect(() => {
    for (const k of [i, i + 1, i - 1]) load(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, refs]);

  // 一覧を画面ごと拡大したまま開いた時は、等倍に戻してから（戻さないと、大きいまま動かせない）
  useLayoutEffect(resetPageZoom, []);

  const go = (d: number): void => setI((cur) => Math.min(refs.length - 1, Math.max(0, cur + d)));
  const { layer, strip, back, imgRef, onPhotoLoad, gap, handlers } = usePhotoGestures({ index: i, count: refs.length, from, onStep: go, onTap: () => setBare((v) => !v), onClose });
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const round: React.CSSProperties = { position: "absolute", background: "rgba(0,0,0,0.45)", border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" };
  const side: React.CSSProperties = { ...round, top: "50%", transform: "translateY(-50%)", fontSize: "1.6rem", width: 40, height: 60, borderRadius: 10 };

  return (
    <div role="dialog" aria-label="写真" style={{ position: "fixed", inset: 0, zIndex: 1100, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none" }}>
      <div ref={back} style={{ position: "absolute", inset: 0, background: "#000" }} />
      <div ref={layer} {...handlers} style={{ position: "absolute", inset: 0, touchAction: "none" }}>
        <div ref={strip} style={{ position: "absolute", inset: 0 }}>
          {[i - 1, i, i + 1]
            .filter((k) => k >= 0 && k < refs.length)
            .map((k) => (
              <div key={k} style={{ position: "absolute", top: 0, bottom: 0, width: "100%", left: `calc(${k} * (100% + ${gap}px))` }}>
                {(urls[k] ?? thumbs[k]) && (
                  <img
                    ref={imgRef(k)}
                    src={urls[k] ?? thumbs[k]}
                    alt=""
                    draggable={false}
                    onLoad={() => onPhotoLoad(k)}
                    style={{ display: "block", width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }}
                  />
                )}
              </div>
            ))}
        </div>
      </div>
      {!urls[i] && (
        <span style={{ position: "absolute", bottom: "calc(28px + env(safe-area-inset-bottom))", left: 0, right: 0, textAlign: "center", color: "#ddd", fontSize: "0.85rem", pointerEvents: "none" }}>
          {failed[i] ? (
            <button type="button" onClick={() => load(i)} style={{ pointerEvents: "auto", background: "rgba(0,0,0,0.6)", border: "1px solid #666", borderRadius: 999, color: "#eee", padding: "8px 16px", fontSize: "0.85rem" }}>
              大きい写真を読めなかった。もう一度
            </button>
          ) : (
            "読み込み中…"
          )}
        </span>
      )}
      {!bare && (
        <>
          <button type="button" aria-label="閉じる" onClick={onClose} style={{ ...round, top: "calc(10px + env(safe-area-inset-top))", left: 10, width: 42, height: 42, borderRadius: 999, fontSize: "1.15rem" }}>
            ✕
          </button>
          {refs.length > 1 && (
            <span style={{ position: "absolute", top: "calc(20px + env(safe-area-inset-top))", left: 60, right: 60, textAlign: "center", color: "#ddd", fontSize: "0.85rem", pointerEvents: "none", textShadow: "0 0 4px #000" }}>
              {i + 1} / {refs.length}
            </span>
          )}
          {arrows && i > 0 && (
            <button type="button" aria-label="前の写真" onClick={() => go(-1)} style={{ ...side, left: 6 }}>
              ‹
            </button>
          )}
          {arrows && i < refs.length - 1 && (
            <button type="button" aria-label="次の写真" onClick={() => go(1)} style={{ ...side, right: 6 }}>
              ›
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default PhotoPager;
