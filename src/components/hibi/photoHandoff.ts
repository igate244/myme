// src/components/hibi/photoHandoff.ts — 大きく見る画面の写真から、拡大の画面（PhotoPager）へ、触っている指ごと渡す
//
// 作品・記録の画面で、写真をそのままつまむ・2回たたくだけで拡大できるように（2027-01-02）。
import type { Zoom } from "../../domain/photoZoom";

export interface Handoff {
  /** いま触れている2本の指（画面の座標） */
  fingers?: Array<{ id: number; x: number; y: number }>;
  /** 写真が、いま出ている所（画面の座標） */
  box?: { x: number; y: number; w: number; h: number };
  /** 1回たたいて開いた。すぐもう1回たたいたら拡大する */
  tap?: { x: number; y: number; t: number };
}

/** いま出ている所に重なる倍率と位置（fit＝拡大の画面で等倍の時の大きさ） */
export const zoomOf = (box: NonNullable<Handoff["box"]>, fitWidth: number, screen: { w: number; h: number }): Zoom => ({ s: box.w / fitWidth, x: box.x + box.w / 2 - screen.w / 2, y: box.y + box.h / 2 - screen.h / 2 });
