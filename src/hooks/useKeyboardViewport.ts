// src/hooks/useKeyboardViewport.ts — キーボードが出ても、画面いっぱいの入力画面の下の道具が隠れないようにする（2026-12-20）
//
// Android の Chrome はキーボードを画面の上に重ねるだけで、position: fixed の画面の高さは変わらない。
// 見えている範囲（visualViewport）の上と高さに合わせて、入力画面の位置と高さを変える。
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

export const useKeyboardViewport = (): CSSProperties => {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = (): void => {
      // キーボードが出ていない（見えている高さが画面とほぼ同じ）ときは、ふつうの inset: 0 のまま
      const covered = window.innerHeight - vv.height > 80;
      setBox(covered ? { top: vv.offsetTop, height: vv.height } : null);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return box ? { top: box.top, height: box.height, bottom: "auto" } : {};
};
