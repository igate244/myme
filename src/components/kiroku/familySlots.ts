// src/components/kiroku/familySlots.ts — 家族の写真のための空のファイルを、切らさないように作っておく
//
// 作品1点に2つ使う（元の写真と、一覧用の小さい写真）。減っていたら、MYME を開いてドライブにつながった時に足す。
import { SERVER_BACKUP_ACCOUNT } from "../../config";
import type { LifeStore } from "../../domain/LifeStore";
import { sharedWith } from "../../domain/growthShare";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { letFamilySeeAll } from "./linkedMovies";
import { growthShareQ, workSlotsQ } from "../../store/queries";

export const SLOTS_FULL = 120;
const SLOTS_LOW = 80;
const AT_ONCE = 5;

let running: Promise<void> | null = null;

/**
 * onStep：何個のうち何個できたか。途中で切れても、できた分はそのまま使える。
 * onStep を渡すのは、本人が「用意する」を押した時だけ。その時は、まだだれも足していなくても作る（招待の前に自分で試せるように）
 */
export const refillSlots = async (store: LifeStore, onStep?: (done: number, all: number) => void): Promise<void> => {
  // Google の画面から戻った時に、裏の「減っていたら足す」が先に動いていることがある。押した時の分は、それに相乗りせず、必ず自分で最後までやる
  while (running) {
    if (!onStep) return running;
    await running.catch(() => undefined);
  }
  running = (async () => {
    if (store.backend.kind !== "cloud" || !driveService.isSignedIn) {
      if (onStep) throw new Error("ドライブにつながっていない");
      return;
    }
    const share = await store.get(growthShareQ);
    const have = await store.get(workSlotsQ);
    if (!onStep && sharedWith(share).length === 0 && !share.folderId) return;
    if (!onStep && share.folderId && have >= SLOTS_LOW) return;
    const folderId = await driveService.familyFolder(share.folderId, SERVER_BACKUP_ACCOUNT);
    if (folderId !== share.folderId) await store.changeGrowthShare((s) => ({ ...s, folderId }));
    if (onStep) await letFamilySeeAll(store).catch((e: unknown) => console.warn(e));
    const want = Math.max(0, SLOTS_FULL - have);
    let started = 0;
    let done = 0;
    onStep?.(0, want);
    const worker = async (): Promise<void> => {
      while (started < want) {
        started += 1;
        await store.addWorkSlot(await driveService.emptyFile(folderId));
        done += 1;
        onStep?.(done, want);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  })().finally(() => {
    running = null;
  });
  return running;
};

/** 用意できなかった理由を、短い言葉で */
export const slotProblem = (e: unknown): string => {
  const text = e instanceof Error ? e.message : String(e);
  if (e instanceof DriveAuthError || /popup|closed|access_denied|つながっていない|キャンセル/i.test(text)) return "ドライブにつながらなかった。もう一度押して、出てきた Google の画面で許可してね";
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return "電波が切れたみたい。電波のいい所で、もう一度押してね";
  if (/storageQuotaExceeded/.test(text)) return "ドライブの容量がいっぱいみたい";
  const code = /"reason":\s*"(\w+)"/.exec(text)?.[1] ?? /\((\d{3})\)/.exec(text)?.[1] ?? text.slice(0, 60);
  return `ドライブに断られた（${code}）。もう一度押してもだめなら、この画面を Claude に見せてね`;
};
