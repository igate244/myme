// src/family/data.ts — サーバーから来た中身を、画面で使う形にする
import { isMovie, normalizeWork, type Work, type WorkPhoto } from "../domain/growth";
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
  /** 「AIに聞く」が使える */
  ask?: boolean;
  owner?: boolean;
}

export interface FamilyView {
  me: { id: string; name: string };
  children: GrowthChild[];
  logs: GrowthLog[];
  works: Work[];
  /** 自分が入れた作品 */
  mine: Set<string>;
  /** 自分が書いた文の記録 */
  mineLogs: Set<string>;
  /** まだ送っている途中の記録（作品も文も） */
  sending: Set<string>;
  /** 本人（家族が残したものも直せる） */
  owner: boolean;
  words: Map<string, Word[]>;
  /** 「AIに聞く」を出す */
  canAsk: boolean;
}

/** 写真に、どの写真かの印を付ける（順番が変わっても、取りちがえない） */
const marked = (raw: unknown): unknown => {
  const photos = (raw as { photos?: unknown }).photos;
  return Array.isArray(photos) ? { ...(raw as object), photos: photos.map((p: { ref?: string; k?: string }) => (p?.k ? { ...p, ref: `${p.ref}~${p.k}` } : p)) } : raw;
};
const isMine = (raw: unknown): boolean => typeof raw === "object" && raw !== null && (raw as { mine?: unknown }).mine === true;

/** HEIC なども、サーバーが見られる形に直して渡すので、ふつうの写真と同じに扱う。動画の印だけ残す */
const plain = (list: WorkPhoto[]): WorkPhoto[] => list.map((p) => ({ ref: p.ref, w: p.w, h: p.h, ...(isMovie(p) ? { type: p.type } : {}), ...(p.drive !== undefined ? { drive: p.drive } : {}) }));

/** 送っている途中の作品も、入れたその場で並べて見せる（写真は端末の中から） */
export const jobWork = (j: Job): Work => ({ ...j.work, photos: [...(j.edit?.kept ?? []), ...plain(j.photos.map((p, i) => ({ ref: `job:${j.id}/${i}`, w: p.w, h: p.h, type: p.type })))] });

export const jobLog = (j: Job): GrowthLog | null => (j.log ? { ...j.log, ...(j.photos.length > 0 ? { photos: jobWork(j).photos } : {}) } : null);

export const viewOf = (d: AllData, jobs: Job[]): FamilyView => {
  const works = d.works.flatMap((raw): Work[] => {
    const w = normalizeWork(marked(raw));
    return w ? [{ ...w, photos: plain(w.photos) }] : [];
  });
  const have = new Set([...d.works, ...d.logs].map((x) => String((x as { id?: unknown }).id)));
  const ahead = jobs.filter((j) => !j.edit && !have.has(j.id) && !j.bad);
  /** 直して、写真を送っている途中の記録。送り終わるまで、直したあとの姿で見せる */
  const fixed = new Map(jobs.flatMap((j): Array<[string, Job]> => (j.edit && !j.bad && have.has(j.edit.id) ? [[j.edit.id, j]] : [])));
  const words = new Map<string, Word[]>();
  for (const x of [...d.words].sort((a, b) => a.createdAt - b.createdAt)) words.set(x.workId, [...(words.get(x.workId) ?? []), { id: x.id, name: x.name, text: x.text, createdAt: x.createdAt, mine: x.mine === true }]);
  return {
    me: d.me,
    children: d.children.map((c, i) => ({ ...c, color: CHILD_COLORS[i % CHILD_COLORS.length] })),
    logs: [
      ...d.logs.map((raw) => {
        const g = normalizeGrowthLog(marked(raw));
        const now = fixed.get(g.id);
        if (now) return jobLog(now) ?? g;
        return g.photos ? { ...g, photos: plain(g.photos) } : g;
      }),
      ...ahead.flatMap((j) => jobLog(j) ?? []),
    ],
    works: [...works.map((w) => (fixed.has(w.id) ? jobWork(fixed.get(w.id) as Job) : w)), ...ahead.filter((j) => !j.log).map(jobWork)],
    sending: new Set([...ahead.map((j) => j.id), ...fixed.keys()]),
    mine: new Set(d.works.filter(isMine).map((w) => String((w as { id: unknown }).id))),
    mineLogs: new Set(d.logs.filter(isMine).map((g) => String((g as { id: unknown }).id))),
    owner: d.owner === true,
    canAsk: d.ask === true,
    words,
  };
};

/** 前に見てから新しく入ったもの（自分が入れたものは数えない） */
export const newSince = (v: FamilyView, since: number): { works: Work[]; logs: GrowthLog[] } => ({
  works: v.works.filter((w) => w.createdAt > since && !v.mine.has(w.id) && !v.sending.has(w.id)),
  logs: v.logs.filter((g) => g.createdAt > since && !v.mineLogs.has(g.id) && !v.sending.has(g.id)),
});

/** 直せる・消せるか（決めているのはサーバー。ここは、押せないものを出さないため）。文の記録の写真のページは「log-…」で来る */
export const mayEdit = (v: FamilyView, w: Work): boolean => {
  const id = w.log?.id ?? w.id;
  return !v.sending.has(id) && (v.owner || (w.log ? v.mineLogs : v.mine).has(id));
};
