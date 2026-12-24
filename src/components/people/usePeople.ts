// src/components/people/usePeople.ts — 人と関係性。どの画面からも同じものを読む（2026-12-21）
import { useCallback } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { PeopleBook } from "../../domain/people";
import { peopleQ } from "../../store/queries";
import { useLive } from "../../store/useLive";

const EMPTY: PeopleBook = { people: [], relations: [] };

export const usePeople = (): { book: PeopleBook; loaded: boolean; change: (fn: (book: PeopleBook) => PeopleBook) => Promise<void> } => {
  const store = useLifeStore();
  const live = useLive(peopleQ);
  const change = useCallback((fn: (book: PeopleBook) => PeopleBook) => store.changePeople(fn), [store]);
  return { book: live.data ?? EMPTY, loaded: live.data !== undefined, change };
};

/* ---- どの画面からでも人のページ・人の一覧を開く（App の PersonHost が受け取る） ---- */
export type PersonOpen = { kind: "person"; id: string } | { kind: "choose"; ids: string[]; name: string; entryId: string } | { kind: "list" };
const openers = new Set<(o: PersonOpen) => void>();
export const onPersonOpen = (fn: (o: PersonOpen) => void): (() => void) => {
  openers.add(fn);
  return () => openers.delete(fn);
};
export const openPerson = (o: PersonOpen): void => openers.forEach((fn) => fn(o));
