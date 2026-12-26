// src/domain/homePhoto.ts — ホームの写真（2026-12-26 本人「写真は固定のやつ一枚。お気に入りのを選んであげる形。画質良いやつで」）
//
// 写真そのものはクラウドの photoThumbs/homePhoto に1枚だけ（1つの文書に入る大きさまで）。設定 homePhoto には、どの写真かの印と見せる位置だけ持つ。
export interface HomePhoto {
  /** 選び直すたびに変わる印。端末の控えが古いかどうかを見る */
  id: string;
  /** 見せる位置（0〜100。CSS の object-position） */
  x: number;
  y: number;
}
/** photoThumbs の文書の名前 */
export const HOME_PHOTO_DOC = "homePhoto";
/** 選んだばかりの写真で見せる位置。顔は上のほうにあることが多い */
export const FIRST_POSITION = { x: 50, y: 35 };

const percent = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback);
export const normalizeHomePhoto = (raw: unknown): HomePhoto | null => {
  const r = (raw && typeof raw === "object" ? raw : {}) as { id?: unknown; x?: unknown; y?: unknown };
  return typeof r.id === "string" && r.id ? { id: r.id, x: percent(r.x, FIRST_POSITION.x), y: percent(r.y, FIRST_POSITION.y) } : null;
};

type Size = { width: number; height: number };
/** 写真を指で dx, dy だけ動かしたときの位置。枠いっぱいに広げた写真の、はみ出している分の中で動く */
export const dragPosition = (from: { x: number; y: number }, dx: number, dy: number, box: Size, image: Size): { x: number; y: number } => {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  const move = (at: number, d: number, room: number): number => (room < 1 ? at : Math.min(100, Math.max(0, at - (d / room) * 100)));
  return { x: move(from.x, dx, image.width * scale - box.width), y: move(from.y, dy, image.height * scale - box.height) };
};

/** 残す大きさ。幅が1440px あれば、スマホの画面いっぱいに出してもぼやけない（小さい写真は、そのまま） */
export const homePhotoScale = (image: Size): number => Math.min(1, Math.max(1440 / image.width, 860 / image.height));
