// src/components/growth/growthParts.ts — 成長の画面で使う言葉と、写真の読み方の受け渡し
//
// components/growth は 家族用のアプリでも同じものを使う。日記・お金・ドライブなど MYME だけのものは、
// ここから import しない（MYME の側でつなぐのは kiroku/GrowthSection と kiroku/mymePhotos だけ）。
import { createContext, useContext } from "react";
import { gradeOf, workNendo, type Child, type GrowthEntry, type Work, type WorkPhoto } from "../../domain/growth";
import { formatExactAge } from "../../utils/dateUtils";
import type { VideoFeed } from "../../utils/videoStream";

export type GrowthChild = Child & { color: string };

/** 動画：端末の中にあれば blob、無ければ少しずつ読む feed */
export interface VideoSource {
  blob?: Blob;
  feed?: VideoFeed;
  /** この端末で再生できない時に、代わりに開く所（ドライブの画面） */
  elsewhere?: string | null;
}

export interface PhotoSource {
  /** 一覧用の小さい写真のアドレス。読めなければ例外 */
  thumb: (ref: string) => Promise<string>;
  /** 大きい写真のアドレス（押したときだけ呼ぶ） */
  full: (ref: string) => Promise<string>;
  /** 動画の読み方。押した流れの中で呼ぶ */
  video?: (ref: string) => Promise<VideoSource>;
  /** ドライブで開く動画の、開くアドレス。開けなければ null */
  outside?: (p: WorkPhoto) => string | null | Promise<string | null>;
  /** 開けない時の言葉と、その下の小さい言葉 */
  closed?: string;
  closedHint?: string;
  /** 増えたら、読めなかった写真をもう一度読む */
  version: number;
  /** 読めなかった時に、写真の場所に出す言葉。無ければ「写真」 */
  why?: (e: unknown) => string;
  /** もう一度やっても同じか */
  never?: (e: unknown) => boolean;
}

const none = (): Promise<string> => Promise.reject(new Error("写真の読み方がありません"));
export const PhotoSourceContext = createContext<PhotoSource>({ thumb: none, full: none, version: 0 });
export const usePhotoSource = (): PhotoSource => useContext(PhotoSourceContext);

const UNKNOWN_CHILD = { name: "（一覧にない人）", color: "#a39b8d" };
export const childOf = (list: GrowthChild[], id: string): GrowthChild => list.find((c) => c.id === id) ?? { id, ...UNKNOWN_CHILD };

/** 「10月30日」 */
export const dayText = (date: string): string => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

/** 日付の分からない作品の時期（「年中のころ」「2024年度のころ」） */
export const eraText = (child: Child, nendo: number | null): string => {
  if (nendo === null) return "時期が分からない";
  const g = gradeOf(child.birthDate, nendo);
  return g === "生まれた年" ? g : `${g ?? `${nendo}年度`}のころ`;
};

/** いくつの時か。日付が分からなければ学年 */
export const ageText = (child: Child, w: { date?: string }, nendo: number | null): string => (w.date ? formatExactAge(child.birthDate, w.date) : eraText(child, nendo));

/** 「年中・2026年10月・絵」の前の2つ */
export const whenText = (child: Child, w: Work): string => {
  const n = workNendo(w);
  const grade = n === null ? null : gradeOf(child.birthDate, n);
  return [grade ?? (n === null ? null : `${n}年度`), w.date ? `${w.date.slice(0, 4)}年${Number(w.date.slice(5, 7))}月${Number(w.date.slice(8, 10))}日` : "日付は分からない"].filter(Boolean).join("・");
};

export type WorksEntry = Extract<GrowthEntry, { type: "works" }>;
