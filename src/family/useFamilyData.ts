// src/family/useFamilyData.ts — 開いたらまず端末の控えを出し、裏でサーバーの今の中身に入れかえる
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, getJson, sendJson } from "./api";
import { viewOf, type AllData, type FamilyView } from "./data";
import { getKv, setKv, wipe, type Job } from "./local";
import { addJobs, dropJob, forgetSent, jobs as readJobs, queueState, runQueue, sendNow, subscribeQueue, type QueueState } from "./queue";

const FRESH_MS = 2 * 60_000;

export interface FamilyData {
  view: FamilyView | null;
  canAdd: boolean;
  /** 写真の用意がまだの時、本人か家族か。済んでいれば null */
  notReady: "owner" | "family" | null;
  /** 招待されていない（外された） */
  shut: boolean;
  /** 今の中身を読めなかった（控えを出しているか、何も無いか） */
  offline: boolean;
  queue: QueueState;
  /** 入れられなかった写真 */
  bad: Job[];
  /** 読めなかった写真を読み直すための番号 */
  version: number;
  reload: () => Promise<void>;
  add: (jobs: Job[]) => Promise<void>;
  drop: (id: string) => Promise<void>;
  /** 動画も、Wi-Fi を待たずに送る */
  sendAll: () => void;
  /** サーバーに頼んで、読み直す。だめなら false */
  change: (method: "POST" | "PUT" | "DELETE", path: string, body?: unknown) => Promise<boolean>;
  /** 何点かをまとめて直す。途中でだめなら false（もう一度押すと、はじめから同じ形に直る） */
  changeAll: (list: Array<{ path: string; body: unknown }>) => Promise<boolean>;
}

export const useFamilyData = (uid: string): FamilyData => {
  const [data, setData] = useState<AllData | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [shut, setShut] = useState(false);
  const [offline, setOffline] = useState(false);
  const [version, setVersion] = useState(0);
  const queue = useSyncExternalStore(subscribeQueue, queueState);
  const readAt = useRef(0);
  const waiting = useRef(false);
  const alive = useRef(true);

  const close = useCallback(async (): Promise<void> => {
    await wipe();
    if (!alive.current) return;
    setData(null);
    setJobs([]);
    setShut(true);
  }, []);
  const showJobs = useCallback(async (): Promise<void> => {
    const list = await readJobs().catch((): Job[] => []);
    if (alive.current) setJobs(list);
  }, []);

  const reload = useCallback(async (): Promise<void> => {
    const since = Date.now();
    try {
      const next = await getJson<AllData>("all");
      if (!alive.current) return;
      readAt.current = Date.now();
      setShut(false);
      setOffline(false);
      setData(next);
      waiting.current = next.ready === false;
      setVersion((v) => v + 1);
      await setKv("all", next);
      await forgetSent(new Set([...next.works, ...next.logs].map((w) => String((w as { id?: unknown }).id))), since);
      await showJobs();
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) await close();
      else {
        console.error(e);
        if (alive.current) setOffline(true);
      }
    }
  }, [close, showJobs]);

  const push = useCallback((now?: boolean): void => {
    (now === true ? sendNow : runQueue)(() => void reload()).then(showJobs, (e: unknown) => {
      if (e instanceof ApiError && e.status === 403) void close();
      else console.error(e);
    });
  }, [reload, showJobs, close]);

  useEffect(() => {
    alive.current = true;
    void (async () => {
      // 前に別の人が入っていた端末では、その人の控えを出さない
      if ((await getKv<string>("uid")) !== uid) {
        await wipe();
        await setKv("uid", uid);
      }
      const kept = await getKv<AllData>("all");
      if (!alive.current) return;
      if (kept) setData((cur) => cur ?? kept);
      await showJobs();
      await reload();
      push();
    })();
    const back = (): void => {
      if (document.visibilityState !== "visible") return;
      push();
      // 用意を済ませて戻ってきた時は、すぐ読み直す
      if (waiting.current || Date.now() - readAt.current > FRESH_MS) void reload();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.("change", back);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      conn?.removeEventListener?.("change", back);
    };
  }, [uid, reload, push, showJobs]);

  const add = useCallback(async (list: Job[]): Promise<void> => {
    await addJobs(list);
    await showJobs();
    push();
  }, [push, showJobs]);
  const drop = useCallback(async (id: string): Promise<void> => {
    await dropJob(id);
    await showJobs();
  }, [showJobs]);
  const tell = useCallback(async (list: Array<["POST" | "PUT" | "DELETE", string, unknown]>): Promise<boolean> => {
    let done = 0;
    try {
      for (const [method, path, body] of list) {
        await sendJson(method, path, body);
        done += 1;
      }
    } catch (e) {
      console.error(e);
      if (e instanceof ApiError && e.status === 403 && e.code === "not-invited") await close();
      else if (done > 0) await reload();
      return false;
    }
    await reload();
    return true;
  }, [reload, close]);
  const change = useCallback((method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<boolean> => tell([[method, path, body]]), [tell]);
  const changeAll = useCallback((list: Array<{ path: string; body: unknown }>): Promise<boolean> => tell(list.map((x) => ["PUT", x.path, x.body])), [tell]);

  const view = useMemo(() => (data ? viewOf(data, jobs) : null), [data, jobs]);
  const bad = useMemo(() => jobs.filter((j) => j.bad), [jobs]);
  return { view, canAdd: data?.canAdd ?? false, notReady: data?.ready === false ? (data.owner ? "owner" : "family") : null, shut, offline, queue, bad, version, reload, add, drop, sendAll: () => push(true), change, changeAll };
};
