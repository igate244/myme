// src/family/data.ts — サーバーから来た中身を、画面で使う形にする
import { normalizeWork, type Work } from "../domain/growth";
import { normalizeGrowthLog, type GrowthLog } from "../domain/models";
import type { Word } from "../components/growth/Words";
import type { GrowthChild } from "../components/growth/growthParts";
import { CHILD_COLORS } from "../components/kiroku/common";
import type { Job } from "./local";

/** サーバーの返事そのまま（GET /api/all） */
export interface AllData {
  me: { id: string; name: string };
  children: Array<{ id: string; name: string; birthDate?: string }>;
  logs: unknown[];
  works: unknown[];
  words: Array<{ id: string; workId: string; name: string; text: string; createdAt: number; mine?: boolean }>;
  /** 写真を入れる場所の空きがある */
  canAdd: boolean;
  /** 写真を見せる用意が済んでいる（本人が MYME の「共有」で押す）。前の控えには無い */
  ready?: boolean;
  owner?: boolean;
}

export interface FamilyView {
  me: { id: string; name: string };
  children: GrowthChild[];
  logs: GrowthLog[];
  works: Work[];
  /** 自分が入れた作品 */
  mine: Set<string>;
  words: Map<string, Word[]>;
}

const isMine = (raw: unknown): boolean => typeof raw === "object" && raw !== null && (raw as { mine?: unknown }).mine === true;

/** 送っている途中の作品も、入れたその場で並べて見せる（写真は端末の中から） */
export const jobWork = (j: Job): Work => ({ ...j.work, photos: j.photos.map((p, i) => ({ ref: `job:${j.id}/${i}`, w: p.w, h: p.h })) });

export const viewOf = (d: AllData, jobs: Job[]): FamilyView => {
  const works = d.works.flatMap((raw): Work[] => {
    const w = normalizeWork(raw);
    // HEIC なども、サーバーが見られる形に直して渡すので、ふつうの写真と同じに扱う
    return w ? [{ ...w, photos: w.photos.map(({ ref, w: pw, h }) => ({ ref, w: pw, h })) }] : [];
  });
  const have = new Set(works.map((w) => w.id));
  const words = new Map<string, Word[]>();
  for (const x of [...d.words].sort((a, b) => a.createdAt - b.createdAt)) words.set(x.workId, [...(words.get(x.workId) ?? []), { id: x.id, name: x.name, text: x.text, createdAt: x.createdAt, mine: x.mine === true }]);
  return {
    me: d.me,
    children: d.children.map((c, i) => ({ ...c, color: CHILD_COLORS[i % CHILD_COLORS.length] })),
    logs: d.logs.map(normalizeGrowthLog),
    works: [...works, ...jobs.filter((j) => !have.has(j.id) && !j.bad).map(jobWork)],
    mine: new Set(d.works.filter(isMine).map((w) => String((w as { id: unknown }).id))),
    words,
  };
};

/** 前に見てから新しく入ったもの（自分が入れたものは数えない） */
export const newSince = (v: FamilyView, since: number): { works: Work[]; logs: GrowthLog[] } => ({
  works: v.works.filter((w) => w.createdAt > since && !v.mine.has(w.id) && !w.photos.some((p) => p.ref.startsWith("job:"))),
  logs: v.logs.filter((g) => g.createdAt > since),
});
