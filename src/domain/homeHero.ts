// src/domain/homeHero.ts — ホームのいちばん上に出す写真と言葉を選ぶ（2026-12-26 本人が「写真の案」を選択）
//
//   * 今日の日記に写真があれば、今日の写真と今日の1行
//   * 今日の写真が無ければ、昔の同じ日の写真（写真のある、いちばん新しい年）。今日もう書いていれば言葉は今日のもの
//   * 昔の同じ日も無ければ、写真なし
import { sameDay } from "./diary";
import type { DiaryEntry } from "./models";
import { isVideo } from "./photos";

export interface HomeHero {
  /** 今日の日記（足した順） */
  written: DiaryEntry[];
  /** 昔の同じ日 */
  memory: DiaryEntry | null;
  /** 出す写真の候補。先頭から試して、読めなければ次へ */
  photos: string[];
  /** photos が昔の写真か */
  old: boolean;
}

/** 動画は絵が無いことがあるので後ろに */
const photosFirst = (refs: string[], resolve: (ref: string) => string): string[] => {
  const video = (r: string): boolean => isVideo(resolve(r));
  return [...refs.filter((r) => !video(r)), ...refs.filter(video)];
};

export const homeHero = (entries: DiaryEntry[], today: string, resolve: (ref: string) => string = (r) => r): HomeHero => {
  const same = sameDay(entries, today);
  const written = same.filter((e) => e.date === today);
  const past = same.filter((e) => e.date < today);
  const memory = past.find((e) => (e.photos ?? []).length > 0) ?? past.find((e) => e.text.trim() !== "") ?? null;
  const mine = photosFirst(written.flatMap((e) => e.photos ?? []), resolve);
  if (mine.length > 0) return { written, memory, photos: mine, old: false };
  return { written, memory, photos: photosFirst(memory?.photos ?? [], resolve), old: true };
};

/** 日記の始めの1行 */
export const firstLine = (text: string): string => text.split("\n").map((l) => l.trim()).find((l) => l !== "") ?? "";
