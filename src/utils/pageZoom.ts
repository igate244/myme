// src/utils/pageZoom.ts — スマホのブラウザが、画面ごと拡大しているのを元に戻す（2027-01-02 本人「すくログの方は拡大した後に画像を動かせないわ」）
//
// 一覧を2本指でつまむと、ブラウザが画面ごと拡大する。そのまま写真を開くと、写真の画面は指の動きを自分で受け取るので、
// 大きいまま動かせず、元にも戻せなかった。写真を大きく見る画面を開く時に、ここで等倍に戻す。
export const resetPageZoom = (): void => {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta || (window.visualViewport?.scale ?? 1) <= 1.01) return;
  const before = meta.content;
  if (/maximum-scale/.test(before)) return; // 戻している途中
  meta.content = `${before}, maximum-scale=1`;
  // 一覧に戻ったら、また拡大できるように
  setTimeout(() => (meta.content = before), 400);
};
