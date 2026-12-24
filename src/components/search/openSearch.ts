// src/components/search/openSearch.ts — どの画面からでも検索を開く（出すのは App の SearchHost）
import type { SearchKind } from "../../domain/search";

export type SearchTab = SearchKind | "all";
type Listener = (tab: SearchTab | null) => void;
const listeners = new Set<Listener>();

export const openSearch = (tab: SearchTab = "all"): void => listeners.forEach((fn) => fn(tab));
/** 上に重なった人のページから日記へ移るときなど、検索を下に残さない */
export const closeSearch = (): void => listeners.forEach((fn) => fn(null));
export const onSearchOpen = (fn: Listener): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
