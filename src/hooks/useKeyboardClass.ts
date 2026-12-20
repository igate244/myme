// src/hooks/useKeyboardClass.ts — キーボードが出ている間、<html> に kb-open を付ける（2026-12-20 夜）
//
// index.html の viewport に interactive-widget=resizes-content を入れたので、Android ではキーボードが出ると
// 画面そのもの（window.innerHeight）が縮み、全画面の入力画面も勝手に縮んで、閉じると元に戻る。
// そのままだと下のタブや＋ボタンがキーボードの上に浮くので、キーボードの間だけ隠す（.hide-on-kb）。
import { useEffect } from "react";

export const useKeyboardClass = (): void => {
  useEffect(() => {
    const vv = window.visualViewport;
    let full = { width: window.innerWidth, height: window.innerHeight };
    const update = (): void => {
      // 向きが変わったら測り直す
      if (window.innerWidth !== full.width) full = { width: window.innerWidth, height: window.innerHeight };
      if (window.innerHeight > full.height) full.height = window.innerHeight;
      const shrunk = window.innerHeight < full.height * 0.8; // Android（画面が縮む）
      const covered = vv ? window.innerHeight - vv.height > 120 : false; // iPhone（上に重なる）
      document.documentElement.classList.toggle("kb-open", shrunk || covered);
    };
    update();
    window.addEventListener("resize", update);
    vv?.addEventListener("resize", update);
    document.addEventListener("focusout", update);
    // 戻るでキーボードだけ閉じたとき、知らせが途中で止まることがあるので、念のため少しずつ測り直す
    const poll = setInterval(update, 500);
    return () => {
      window.removeEventListener("resize", update);
      vv?.removeEventListener("resize", update);
      document.removeEventListener("focusout", update);
      clearInterval(poll);
      document.documentElement.classList.remove("kb-open");
    };
  }, []);
};
