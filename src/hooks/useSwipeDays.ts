// src/hooks/useSwipeDays.ts — 横に払って前の日・次の日（ホームのからだの所と、からだの「今日」。2026-12-27 本人の希望）
//
// 払う向きと強さは日記の画面と同じ（右へ払うと前の日、左へ払うと次の日）。使う側の要素には touchAction: "pan-y" を付ける。
import React, { useLayoutEffect, useRef } from "react";
import { inSideScroll } from "../components/hibi/EntryBody";

/** 画面のはしから始まる横の動きは、スマホの「戻る」なので拾わない（px） */
const EDGE = 28;

type Handlers = { onTouchStart: (e: React.TouchEvent) => void; onTouchEnd: (e: React.TouchEvent) => void; onTouchCancel: () => void };

export const useSwipeDays = (move: (days: 1 | -1) => void): Handlers => {
  const from = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      const edge = t.clientX < EDGE || t.clientX > window.innerWidth - EDGE;
      from.current = e.touches.length === 1 && !edge && !inSideScroll(e.target) ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd: (e) => {
      const start = from.current;
      from.current = null;
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - start.t < 800) move(dx < 0 ? 1 : -1);
    },
    // スマホが「戻る」や縦の送りとして引き取ったとき
    onTouchCancel: () => {
      from.current = null;
    },
  };
};

/** 日付を動かしたときの、中身のすべりこみ（動かすたびに作り直してよい所は key と一緒に使う） */
export const slideIn = (dir: 0 | 1 | -1): string | undefined => (dir === 0 ? undefined : `${dir > 0 ? "hibiFromRight" : "hibiFromLeft"} 0.22s ease-out`);

/** 中身を作り直さずにすべりこませる（選んでいる項目や期間を残したい、からだの画面用）。返した ref を中身に付ける */
export const useSlideIn = (date: string | undefined, dir: 0 | 1 | -1): React.RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(date);
  useLayoutEffect(() => {
    const el = ref.current;
    if (seen.current === date) return;
    seen.current = date;
    if (!el) return;
    el.style.animation = "none";
    void el.offsetWidth; // 同じ向きに続けて動かしたときも、はじめから動かす
    el.style.animation = slideIn(dir) ?? "none";
  }, [date, dir]);
  return ref;
};
