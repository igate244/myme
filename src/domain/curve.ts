// src/domain/curve.ts — 折れ線を、なめらかな1本の線にする（グラフの見た目）
//
// 点は必ず通り、点と点の間で、記録より高くも低くもならない（単調な3次曲線）。行き過ぎる丸め方だと、100点を超えたように見えてしまう。

type P = readonly [number, number];
const n = (v: number): string => String(Math.round(v * 100) / 100);

/** SVG の path の d。点が1つなら空 */
export const smoothPath = (pts: P[]): string => {
  if (pts.length < 2) return "";
  const slope = pts.slice(1).map(([x, y], i) => (y - pts[i][1]) / (x - pts[i][0] || 1));
  const tan = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === pts.length - 1) return slope[slope.length - 1];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b); // 山と谷は平らに。上りつづける所は、ゆるいほうに寄せる
  });
  return pts.slice(1).reduce((d, [x, y], i) => {
    const [px, py] = pts[i];
    const h = (x - px) / 3;
    return `${d}C${n(px + h)} ${n(py + tan[i] * h)} ${n(x - h)} ${n(y - tan[i + 1] * h)} ${n(x)} ${n(y)}`;
  }, `M${n(pts[0][0])} ${n(pts[0][1])}`);
};

/** 線の下をうすく塗る形（base まで） */
export const areaPath = (pts: P[], base: number): string => (pts.length < 2 ? "" : `${smoothPath(pts)}L${n(pts[pts.length - 1][0])} ${n(base)}L${n(pts[0][0])} ${n(base)}Z`);
