// src/components/growth/growthParts.ts — 成長の画面で使う言葉と、写真の読み方の受け渡し
//
// components/growth は 家族用のアプリでも同じものを使う。日記・お金・ドライブなど MYME だけのものは、
// ここから import しない（MYME の側でつなぐのは kiroku/GrowthSection と kiroku/mymePhotos だけ）。
import { createContext, useContext } from "react";
import { gradeOf, kidsOf, workNendo, type Child, type GrowthEntry, type Work, type Whose, type WorkPhoto } from "../../domain/growth";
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

/** その記録の子ども、全員 */
export const kidsIn = (list: GrowthChild[], x: Whose): GrowthChild[] => kidsOf(x).map((id) => childOf(list, id));
/** 「花子・太郎」 */
export const namesOf = (kids: Child[]): string => kids.map((c) => c.name).join("・");

/** 「10月30日」 */
export const dayText = (date: string): string => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

export const dateLong = (date: string): string => `${date.slice(0, 4)}年${dayText(date)}`;

/** 日付の分からない作品の時期（「年中のころ」「2024年度のころ」） */
export const eraText = (child: Child, nendo: number | null): string => {
  if (nendo === null) return "時期が分からない";
  const g = gradeOf(child.birthDate, nendo);
  return g === "生まれた年" ? g : `${g ?? `${nendo}年度`}のころ`;
};

/** いくつの時か。日付が分からなければ学年 */
export const ageText = (child: Child, w: { date?: string }, nendo: number | null): string => (w.date ? formatExactAge(child.birthDate, w.date) : eraText(child, nendo));

/** 何人かを1行に並べるときの、短い年。「8歳」、1歳までは「5ヶ月」 */
const shortAge = (birthDate: string | undefined, date: string): string => {
  const age = formatExactAge(birthDate, date);
  return /^\d+歳/.exec(age)?.[0] ?? /^\d+ヶ月/.exec(age)?.[0] ?? age;
};
/** 「花子 8歳・太郎 4歳」「花子 小2・太郎 年中のころ」。1人なら、くわしい年だけ（名前は別に大きく出す） */
export const whoText = (kids: Child[], w: { date?: string }, nendo: number | null): string => {
  if (w.date) return kids.map((c) => `${c.name} ${shortAge(c.birthDate, w.date as string)}`.trim()).join("・");
  if (nendo === null) return namesOf(kids);
  // 誕生日の分からない子がいれば、学年の代わりに年度
  const grades = kids.map((c) => gradeOf(c.birthDate, nendo));
  return `${grades.every(Boolean) ? kids.map((c, i) => `${c.name} ${grades[i]}`).join("・") : `${namesOf(kids)} ${nendo}年度`}のころ`;
};

/** 「年中・2026年10月・絵」の前の2つ。何人かのときは、学年は名前の横に出るので、日付だけ */
export const whenText = (kids: Child[], w: Work): string => {
  const n = workNendo(w);
  const grade = n === null || kids.length > 1 ? null : gradeOf(kids[0].birthDate, n);
  if (kids.length > 1 && w.date) return dateLong(w.date);
  return [grade ?? (n === null ? null : `${n}年度`), w.date ? dateLong(w.date) : "日付は分からない"].filter(Boolean).join("・");
};

export type WorksEntry = Extract<GrowthEntry, { type: "works" }>;
