// src/domain/photoZoom.ts — 写真の拡大の計算（2026-12-25）。座標は画面の真ん中を 0 とする px
//
// 写真は画面に収まる大きさ（倍率1）で真ん中に置き、そこから s 倍して (x, y) だけずらす。

export interface Zoom {
  s: number;
  x: number;
  y: number;
}
export interface Size {
  w: number;
  h: number;
}

export const NO_ZOOM: Zoom = { s: 1, x: 0, y: 0 };
export const MAX_ZOOM = 6;
/** ピンチの途中だけ、少し行きすぎてもいい範囲 */
const OVER_MAX = 8;
const UNDER_MIN = 0.7;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** 画面に全部収まるように置いたときの大きさ */
export const fitSize = (photo: Size, screen: Size): Size => {
  if (!photo.w || !photo.h) return screen;
  const k = Math.min(screen.w / photo.w, screen.h / photo.h);
  return { w: photo.w * k, h: photo.h * k };
};

/** 動かせる幅（真ん中から左右・上下に何 px まで）。画面より小さい向きには動かさない */
export const panLimit = (s: number, fit: Size, screen: Size): Size => ({ w: Math.max(0, (fit.w * s - screen.w) / 2), h: Math.max(0, (fit.h * s - screen.h) / 2) });

/** 写真の端が画面の内側に入らない所まで戻す。倍率も 1〜最大に戻す（指の位置 at を動かさずに） */
export const settle = (z: Zoom, fit: Size, screen: Size, at: { x: number; y: number } = { x: 0, y: 0 }): Zoom => {
  const s = clamp(z.s, 1, MAX_ZOOM);
  const r = s === z.s ? z : zoomAt(z, s, at);
  const lim = panLimit(s, fit, screen);
  return { s, x: clamp(r.x, -lim.w, lim.w) || 0, y: clamp(r.y, -lim.h, lim.h) || 0 };
};

/** at にある所が動かないように、s 倍にする */
export const zoomAt = (z: Zoom, s: number, at: { x: number; y: number }, from = 1): Zoom => {
  // from：等倍より小さい所からつまみ始めた時は、その小ささまで
  const next = clamp(s, Math.min(UNDER_MIN, from * UNDER_MIN), OVER_MAX);
  const k = next / z.s;
  return { s: next, x: at.x - (at.x - z.x) * k, y: at.y - (at.y - z.y) * k };
};

/** 端より先へ引っぱったときは、重くする */
export const rubber = (v: number, limit: number): number => {
  const over = Math.abs(v) - limit;
  return over <= 0 ? v : Math.sign(v) * (limit + over * 0.35);
};

/** ダブルタップ：等倍なら押した所を拡大、拡大中なら元に戻す。横長・縦長は画面いっぱいになるまで */
export const doubleTap = (z: Zoom, at: { x: number; y: number }, fit: Size, screen: Size): Zoom => {
  if (z.s > 1.05) return NO_ZOOM;
  const fill = Math.max(screen.w / fit.w, screen.h / fit.h);
  return settle(zoomAt(z, clamp(fill, 2.5, 4), at), fit, screen);
};

/** 左右に送るか（-1＝前、1＝次、0＝戻す）。速さ v は px/ms */
export const pageStep = (dx: number, v: number, width: number): -1 | 0 | 1 => {
  if (Math.abs(v) > 0.35 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 12) return dx < 0 ? 1 : -1;
  if (Math.abs(dx) > width * 0.35) return dx < 0 ? 1 : -1;
  return 0;
};
