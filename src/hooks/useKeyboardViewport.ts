// src/hooks/useKeyboardViewport.ts — キーボードが出ても、画面いっぱいの入力画面の下の道具が隠れないようにする（2026-12-20）
//
// Android の Chrome はキーボードを画面の上に重ねるだけで、position: fixed の画面の高さは変わらない。
// 見えている範囲（visualViewport）の上と高さに合わせて、入力画面の位置と高さを変える。
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

export const useKeyboardViewport = (): CSSProperties => {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  const boxRef = useRef(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = (): void => {
      // キーボードが出ていない（見えている高さが画面とほぼ同じ）ときは、ふつうの inset: 0 のまま
      // 入力欄にいないときはキーボードは出ていない（測り間違いで縮んだまま残らないように）
      const el = document.activeElement as HTMLElement | null;
      const typing = !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
      // index.html の interactive-widget=resizes-content が効く Android では innerHeight ごと縮むので、ここは iPhone などの保険
      const covered = typing && window.innerHeight - vv.height > 80;
      const next = covered ? { top: Math.round(vv.offsetTop), height: Math.round(vv.height) } : null;
      boxRef.current = next !== null;
      // 同じ値なら描き直さない（測り直しを続けても重くしない）
      setBox((cur) => (cur === next || (cur && next && cur.top === next.top && cur.height === next.height) ? cur : next));
    };
    // キーボードを閉じたとき、Chrome が resize を早く出しすぎて高さが小さいまま残ることがあった（シートが上半分だけになり、
    // 下の画面が押せるのに押しても変わらないように見えた：2026-12-20 夜）。少し遅れてもう一度測る
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (): void => {
      update();
      clearTimeout(timer);
      timer = setTimeout(update, 350);
    };
    // Android の戻るでキーボードだけ閉じると、入力欄にフォーカスが残ったまま resize が途中で止まり、
    // 縮んだ高さのまま下にじぶんの画面が透けて見えた（2026-12-20 夜）。キーボードが出ている間は少しずつ測り直し、
    // 閉じたら必ず元の全画面に戻す
    const poll = setInterval(() => {
      if (window.innerHeight - vv.height > 80 || boxRef.current) update();
    }, 300);
    update();
    vv.addEventListener("resize", later);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", later);
    document.addEventListener("focusout", later);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      vv.removeEventListener("resize", later);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", later);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return box ? { top: box.top, height: box.height, bottom: "auto" } : {};
};
