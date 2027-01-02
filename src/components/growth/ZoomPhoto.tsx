// src/components/growth/ZoomPhoto.tsx — 大きく見る画面の写真。押す・つまむ・2回たたくと、拡大の画面へ
import React, { useEffect, useRef } from "react";
import { fitSize } from "../../domain/photoZoom";
import type { WorkPhoto } from "../../domain/growth";
import type { Handoff } from "../hibi/photoHandoff";
import WorkThumb from "./WorkThumb";

const ZoomPhoto: React.FC<{ photo: WorkPhoto; /** ブラウザで開けない形。押した時だけ（ドライブで開く） */ still?: boolean; onZoom: (from?: Handoff) => void }> = ({ photo, still, onZoom }) => {
  const el = useRef<HTMLButtonElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  // 2本目の指が触れたら、画面の送りや、ブラウザの拡大に取られないように（React の onTouch では止められない）
  useEffect(() => {
    const b = el.current;
    if (!b || still) return;
    const stop = (e: TouchEvent): void => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    b.addEventListener("touchstart", stop, { passive: false });
    b.addEventListener("touchmove", stop, { passive: false });
    return () => {
      b.removeEventListener("touchstart", stop);
      b.removeEventListener("touchmove", stop);
    };
  }, [still]);
  const box = (): Handoff["box"] => {
    const r = el.current?.getBoundingClientRect();
    if (!r) return undefined;
    const s = fitSize(photo, { w: r.width, h: r.height });
    return { x: r.left + (r.width - s.w) / 2, y: r.top + (r.height - s.h) / 2, w: s.w, h: s.h };
  };
  const drop = (e: React.PointerEvent): void => void fingers.current.delete(e.pointerId);
  return (
    <button
      ref={el}
      type="button"
      aria-label="拡大して見る"
      onClick={(e) => onZoom(still ? undefined : { tap: { x: e.clientX, y: e.clientY, t: performance.now() } })}
      onPointerDown={(e) => {
        if (still || e.pointerType === "mouse") return;
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.current.size !== 2) return;
        onZoom({ fingers: [...fingers.current].map(([id, p]) => ({ id, ...p })), box: box() });
        fingers.current.clear();
      }}
      onPointerMove={(e) => void (fingers.current.has(e.pointerId) && fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }))}
      onPointerUp={drop}
      onPointerCancel={drop}
      style={{ display: "block", width: "100%", flex: "1 1 46vh", minHeight: "min(46vh, 420px)", maxHeight: "68vh", padding: 0, border: "none", background: "transparent" }}
    >
      <WorkThumb photo={photo.ref} fit="contain" style={{ background: "transparent" }} />
    </button>
  );
};

export default ZoomPhoto;
