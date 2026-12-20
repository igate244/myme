// src/components/people/usePeople.ts — 人と関係性（設定の people）。どの画面からも同じものを読む（2026-12-21）
import { useCallback, useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { PeopleBook } from "../../domain/people";

let cached: PeopleBook | null = null;
const listeners = new Set<() => void>();

export const usePeople = (): { book: PeopleBook; loaded: boolean; save: (next: PeopleBook) => Promise<void> } => {
  const store = useLifeStore();
  const [, setTick] = useState(0);
  useEffect(() => {
    const on = (): void => setTick((t) => t + 1);
    listeners.add(on);
    if (cached === null) {
      store.getPeople().then(
        (b) => {
          cached = b;
          listeners.forEach((fn) => fn());
        },
        (e: unknown) => console.error(e),
      );
    }
    return () => {
      listeners.delete(on);
    };
  }, [store]);
  const save = useCallback(
    async (next: PeopleBook) => {
      cached = next;
      listeners.forEach((fn) => fn());
      await store.savePeople(next);
    },
    [store],
  );
  return { book: cached ?? { people: [], relations: [] }, loaded: cached !== null, save };
};

/** ほかの所（自動取り込みなど）で保存したあと、開いている画面にも知らせる */
export const setPeopleCache = (book: PeopleBook): void => {
  cached = book;
  listeners.forEach((fn) => fn());
};

/* ---- どの画面からでも人のページ・人の一覧を開く（App の PersonHost が受け取る） ---- */
export type PersonOpen = { kind: "person"; id: string } | { kind: "choose"; ids: string[]; name: string; entryId: string } | { kind: "list" };
const openers = new Set<(o: PersonOpen) => void>();
export const onPersonOpen = (fn: (o: PersonOpen) => void): (() => void) => {
  openers.add(fn);
  return () => openers.delete(fn);
};
export const openPerson = (o: PersonOpen): void => openers.forEach((fn) => fn(o));
