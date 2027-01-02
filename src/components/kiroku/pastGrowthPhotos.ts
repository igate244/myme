// src/components/kiroku/pastGrowthPhotos.ts — 昔の日記から入れた記録に、選んだ日記の写真を付ける（1枚ずつ写すので、途中で切れても続きからできる）
import type { LifeStore } from "../../domain/LifeStore";
import type { WorkPhoto } from "../../domain/growth";
import { isPending, keepStagedAs, uploadNow } from "../hibi/uploadQueue";
import { stageDiaryPhoto } from "./stagedPhotos";

export interface PhotoJob {
  id: string;
  date: string;
  refs: string[];
}

/** 付けられた記録の id と、読めなかったわけを返す。押した流れの中で呼ぶ */
export const attachDiaryPhotos = async (store: LifeStore, jobs: PhotoJob[], onStep: (done: number, all: number) => void): Promise<{ done: string[]; bad: unknown }> => {
  const upload = uploadNow(store);
  const all = jobs.reduce((n, j) => n + j.refs.length, 0);
  const done: string[] = [];
  let bad: unknown = null;
  let step = 0;
  for (const job of jobs) {
    const photos: WorkPhoto[] = [];
    for (const ref of job.refs) {
      onStep(step++, all);
      try {
        photos.push(await stageDiaryPhoto(store, ref, job.date));
      } catch (e) {
        console.warn(e);
        bad = e;
      }
    }
    if (photos.length === 0) continue;
    await store.editGrowthLog(job.id, (g) => ({ ...g, photos: [...(g.photos ?? []), ...photos] }));
    if (photos.some((p) => isPending(p.ref))) await keepStagedAs(photos, job.date);
    done.push(job.id);
  }
  void upload();
  return { done, bad };
};
