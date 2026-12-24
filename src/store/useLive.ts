// src/store/useLive.ts — 画面で記録を読む。手元の写しがあればすぐ出て、変わったらその場で新しくなる
import { useCallback, useSyncExternalStore } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import type { Query } from "./queries";

export interface Live<T> {
  /** まだ読めていないときは undefined */
  data: T | undefined;
  loading: boolean;
  /** 読めなかったときだけ入る */
  error: unknown;
  retry: () => void;
}

export const useLive = <T>(q: Query<T>): Live<T> => {
  const store = useLifeStore();
  const subscribe = useCallback((fn: () => void) => store.subscribe(q, fn), [store, q]);
  const data = useSyncExternalStore(subscribe, () => store.peek(q));
  const error = useSyncExternalStore(subscribe, () => store.failure(q));
  const retry = useCallback(() => {
    void store.get(q).catch(() => undefined);
  }, [store, q]);
  return { data, loading: data === undefined && !error, error: data === undefined ? error : undefined, retry };
};

/** 読めるまでの間は仮の値を使う（無くても画面が困らないもの用） */
export const useLiveOr = <T>(q: Query<T>, fallback: T): T => useLive(q).data ?? fallback;
