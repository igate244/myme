// src/domain/homePhoto.ts — ホームの写真（2026-12-26 本人「写真は固定のやつ一枚。お気に入りのを選んであげる形。画質良いやつで」）
//
// 写真そのものはクラウドの photoThumbs/homePhoto に1枚だけ（1つの文書に入る大きさまで）。設定 homePhoto には、どの写真かの印と見せる位置だけ持つ。
// 2026-12-27（v2.91）に本人の希望でホームから写真を外した。また出したくなったときのために、設定も写真も消さずに残し、バックアップにも入れ続ける（出す部品は枝 keep/before-no-photo）。
export interface HomePhoto {
  /** 選び直すたびに変わる印。端末の控えが古いかどうかを見る */
  id: string;
  /** 見せる位置（0〜100。CSS の object-position） */
  x: number;
  y: number;
}
/** 選んだばかりの写真で見せる位置。顔は上のほうにあることが多い */
const FIRST_POSITION = { x: 50, y: 35 };

const percent = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback);
export const normalizeHomePhoto = (raw: unknown): HomePhoto | null => {
  const r = (raw && typeof raw === "object" ? raw : {}) as { id?: unknown; x?: unknown; y?: unknown };
  return typeof r.id === "string" && r.id ? { id: r.id, x: percent(r.x, FIRST_POSITION.x), y: percent(r.y, FIRST_POSITION.y) } : null;
};
