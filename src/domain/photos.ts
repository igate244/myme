// src/domain/photos.ts — 日記の写真の id の形
// 2026-12-20〜 1枚の写真は「大きい写真の id|小さい写真（一覧用）の id」。前に足した写真は「大きい写真の id」だけ
export const splitPhoto = (ref: string): { full: string; thumb: string | null } => {
  const [full, thumb] = ref.split("|");
  return { full, thumb: thumb || null };
};

export const joinPhoto = (full: string, thumb: string | null): string => (thumb ? `${full}|${thumb}` : full);
