// src/family/queue.ts — 入れた写真・動画を送る列（家族用アプリ）
//
// 選んだ写真は、まず端末に控える。画面を閉じても、電波が切れても、次に開いた時に続きから送る。
// 元の写真は縮めずに、少しずつ区切って送る（1回が長いと、弱い電波では終わらない）。
import { ApiError, getJson, putBytes, sendJson } from "./api";
import { isMovie, kidsOf, kindsOf, logWorkId } from "../domain/growth";
import { keepPhoto, localDb, type Job, type JobPhoto } from "./local";

const STEP = 256 * 1024;
const BIG = 16 * STEP; // 4MB
const SMALLEST = 2 * STEP;

export interface QueueState {
  /** これから送る（送っている）記録の数 */
  left: number;
  busy: boolean;
  /** 止まっている理由 */
  why: "wifi" | "offline" | "full" | "login" | "error" | null;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let state: QueueState = { left: 0, busy: false, why: null };
export const queueState = (): QueueState => state;
export const subscribeQueue = (fn: Listener): (() => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const set = (next: Partial<QueueState>): void => {
  state = { ...state, ...next };
  listeners.forEach((f) => f());
};

export const jobs = (): Promise<Job[]> => localDb.jobs.orderBy("createdAt").toArray();
/** 携帯の電波か（分からない端末では、そのまま送る） */
const onMobile = (): boolean => (navigator as Navigator & { connection?: { type?: string } }).connection?.type === "cellular";
const heavy = (j: Job): boolean => j.photos.some((p) => isMovie(p));
/** 「今すぐ送る」を押した。この開いている間だけ */
let hurry = false;

const waiting = async (): Promise<Job[]> => (await jobs()).filter((j) => !j.sent && !j.bad);

export const addJobs = async (list: Job[]): Promise<void> => {
  await localDb.jobs.bulkPut(list);
  set({ left: (await waiting()).length });
};
export const dropJob = async (id: string): Promise<void> => {
  await localDb.jobs.delete(id);
  set({ left: (await waiting()).length });
};
/** 一覧に出てきた分の控えを捨てる。直した分は、送り終わったあとに読んだ一覧なら入っている（since：読み始めた時刻） */
export const forgetSent = async (ids: Set<string>, since: number): Promise<void> => {
  const done = (await jobs()).filter((j) => (j.edit ? j.sent && (j.sentAt ?? 0) <= since : ids.has(j.id))).map((j) => j.id);
  if (done.length > 0) await localDb.jobs.bulkDelete(done);
};

let part = BIG;
const save = (j: Job): Promise<unknown> => localDb.jobs.update(j.id, { photos: j.photos });

/** 1つのファイルを送り終える。前に途中まで送っていれば、その続きから */
const sendFile = async (j: Job, p: JobPhoto, small: boolean): Promise<string> => {
  const file = small ? (p.small as Blob) : p.full;
  const idKey = small ? "smallId" : "fullId";
  const doneKey = small ? "smallDone" : "fullDone";
  let at = 0;
  let id = p[idKey];
  if (id && p[doneKey]) return id;
  if (id) {
    try {
      const s = await getJson<{ at: number; done: boolean }>(`upload/${id}`);
      at = s.done ? file.size : s.at;
    } catch (e) {
      // 長く放っておいて、受け取る番号が無くなっていた。はじめから
      if (!(e instanceof ApiError) || e.status !== 404) throw e;
      id = undefined;
    }
  }
  if (!id) {
    id = (await sendJson<{ id: string }>("POST", "upload", { size: file.size, type: file.type || p.type || "image/jpeg", small })).id;
    p[idKey] = id;
    p[doneKey] = false;
    await save(j);
  }
  let slips = 0;
  while (at < file.size) {
    try {
      const s = await putBytes<{ at: number; done: boolean }>(`upload/${id}?at=${at}`, file.slice(at, at + part));
      if (s.at <= at && !s.done) throw new ApiError(0, "stuck");
      at = s.done ? file.size : s.at;
      slips = 0;
    } catch (e) {
      const weak = e instanceof ApiError && (e.status === 0 || e.status >= 500);
      if (!weak || ++slips > 3) throw e;
      part = Math.max(SMALLEST, Math.floor(part / 2 / STEP) * STEP); // 弱い電波では、小さく区切る
      const s = await getJson<{ at: number; done: boolean }>(`upload/${id}`); // どこまで届いたか聞き直す
      at = s.done ? file.size : s.at;
    }
  }
  p[doneKey] = true;
  await save(j);
  return id;
};

const sendJob = async (j: Job): Promise<void> => {
  const photos: Array<{ full: string; small?: string; w: number; h: number; type?: string; mute?: true }> = [];
  for (const p of j.photos) {
    const small = p.small ? await sendFile(j, p, true) : undefined;
    photos.push({ full: await sendFile(j, p, false), ...(small ? { small } : {}), w: p.w, h: p.h, ...(p.type ? { type: p.type } : {}), ...(p.mute ? { mute: true } : {}) });
  }
  const r = j.log ?? j.work;
  const same = { childId: r.childId, childIds: kidsOf(r), ...(r.date ? { date: r.date } : { nendo: r.nendo }) };
  const body = j.log ? { ...same, tags: j.log.tags, content: j.log.content } : { ...same, marks: kindsOf(j.work), note: j.work.note ?? "" };
  const place = j.log ? "logs" : "works";
  const { keys } = j.edit ? await sendJson<{ keys?: string[] }>("PUT", `${place}/${j.edit.id}`, { ...body, drop: j.edit.drop, add: photos }) : await sendJson<{ keys?: string[] }>("POST", place, { ...body, id: j.id, photos });
  const at = j.edit?.id ?? j.id;
  await Promise.all(j.photos.map((p, i) => (p.small && keys?.[i] ? keepPhoto(`${j.log ? logWorkId(at) : at}~${keys[i]}`, p.small) : undefined)));
  await localDb.jobs.update(j.id, { sent: true, sentAt: Date.now() });
};

let running: Promise<void> | null = null;
let again: ReturnType<typeof setTimeout> | undefined;

/** 動画も、Wi-Fi を待たずに送る */
export const sendNow = (onSent: () => void): Promise<void> => {
  hurry = true;
  return runQueue(onSent);
};

/** 送る。もう送っていれば、それを待つ。onSent は1点送るたび */
export const runQueue = (onSent: () => void): Promise<void> => {
  running ??= (async () => {
    clearTimeout(again);
    try {
      for (;;) {
        const list = await waiting();
        // 文と写真を先に。動画は、携帯の電波なら Wi-Fi になるまで待つ
        const j = list.find((x) => !heavy(x)) ?? (onMobile() && !hurry ? undefined : list[0]);
        set({ left: list.length, busy: j !== undefined, why: list.length > 0 && !j ? "wifi" : null });
        if (!j) return;
        try {
          await sendJob(j);
          onSent();
        } catch (e) {
          if (!(e instanceof ApiError)) throw e;
          // 写真ではない・大きすぎるなど、送り直してもだめなもの。ほかの写真は続ける
          if (e.status === 400) {
            await localDb.jobs.update(j.id, { bad: e.code });
            continue;
          }
          // 直している間に、記録が消された・自分のものではなくなった。足した写真と文は、捨てずに出しておく
          if (j.edit && (e.code === "gone" || e.code === "not-yours")) {
            await localDb.jobs.update(j.id, { bad: e.code });
            continue;
          }
          if (e.status === 403) throw e; // 外された。使う側が端末の控えを消す
          if (e.status === 404 || e.code === "taken") {
            // 受け取りの番号が途中で無くなった：はじめから
            j.photos.forEach((p) => {
              delete p.fullId;
              delete p.smallId;
              p.fullDone = p.smallDone = false;
            });
            await save(j);
          }
          set({ busy: false, why: e.status === 0 ? "offline" : e.status === 401 ? "login" : e.status === 503 ? "full" : "error" });
          again = setTimeout(() => void runQueue(onSent).catch(() => undefined), e.status === 503 ? 10 * 60_000 : 30_000);
          return;
        }
      }
    } finally {
      set({ busy: false });
    }
  })().finally(() => {
    running = null;
  });
  return running;
};
