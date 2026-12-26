// src/domain/photos.ts — 日記の写真の id の形
// 2026-12-20〜 1枚の写真は「大きい写真の id|小さい写真（一覧用）の id」。前に足した写真は「大きい写真の id」だけ
export const splitPhoto = (ref: string): { full: string; thumb: string | null } => {
  const [full, thumb] = ref.split("|");
  return { full, thumb: thumb || null };
};

export const joinPhoto = (full: string, thumb: string | null): string => (thumb ? `${full}|${thumb}` : full);

/**
 * 10年日記の「写真」書き出しのファイル名（例：2025_12_6-1.jpg ＝ 2025年12月6日の1枚目）。
 * 読めない名前は null。
 */
export const parsePastPhotoName = (name: string): { date: string; order: number } | null => {
  const m = /^(\d{4})_(\d{1,2})_(\d{1,2})-(\d+)\.(jpe?g|png|heic|webp)$/i.exec(name.trim());
  if (!m) return null;
  const [y, mo, d, n] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = new Date(`${date}T00:00:00`);
  if (Number.isNaN(check.getTime()) || check.getDate() !== d) return null;
  return { date, order: n };
};

/** 過去写真をドライブに置くときの名前（同じ名前があれば置いた済み＝続きからやり直せる） */
export const pastPhotoDriveNames = (name: string): { full: string; thumb: string } => {
  const base = name.trim().replace(/\.[^.]+$/, "");
  return { full: `10n_${base}.jpg`, thumb: `10n_${base}_小.jpg` };
};

/* 動画（2026-12-20〜）：日記の photos に「video:ドライブの id」で入れる。一覧の小さい絵（最初の1コマ）はクラウドの「id#t」 */
export const VIDEO_PREFIX = "video:";
export const isVideo = (ref: string): boolean => ref.startsWith(VIDEO_PREFIX);
export const videoId = (ref: string): string => ref.slice(VIDEO_PREFIX.length);
export const videoRef = (id: string): string => `${VIDEO_PREFIX}${id}`;
/** ドライブの再生画面 */
export const videoViewUrl = (ref: string): string => `https://drive.google.com/file/d/${encodeURIComponent(videoId(ref))}/view`;

/** 日記に足した写真・動画をドライブに置くときの名前：「日付_時刻.jpg」、小さい写真は「日付_時刻_小.jpg」、動画は「日付_時刻.mp4」など */
const DIARY_FILE = /^(\d{4}-\d{2}-\d{2}_\d+)(_小)?\.([A-Za-z0-9]+)$/;

/**
 * ドライブには上がっているのに、どの日記にもつながっていない写真・動画（2026-12-26）。日記に入れる形で、足した順に返す。
 * used：その id がどこかの日記・下書きで使われているか、本人が外したものか
 */
export const unlinkedUploads = (files: Array<{ id: string; name: string }>, used: (id: string) => boolean): string[] => {
  const groups = new Map<string, { full?: string; thumb?: string; video: boolean; used: boolean }>();
  for (const f of files) {
    const m = DIARY_FILE.exec(f.name);
    if (!m) continue;
    const g = groups.get(m[1]) ?? { video: false, used: false };
    if (used(f.id)) g.used = true;
    if (m[2]) g.thumb = f.id;
    else {
      g.full = f.id;
      g.video = !/^jpe?g$/i.test(m[3]);
    }
    groups.set(m[1], g);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, g]) => (g.used || !g.full ? [] : [g.video ? videoRef(g.full) : joinPhoto(g.full, g.thumb ?? null)]));
};

/** 日記の写真1つに入っているドライブの id（大きい・小さい・動画） */
export const driveIdsOf = (ref: string): string[] => (isVideo(ref) ? [videoId(ref)] : ref.split("|").filter(Boolean));
