// src/components/favorites/common.tsx — 好きなもので共通に使う言葉・色・データ操作
import { useLifeStore } from "../../domain/LifeStoreContext";
import {
  DEFAULT_FAVORITE_GENRES,
  type FavoriteFeeling,
  type FavoriteGenre,
  type FavoriteInsight,
  type FavoriteItem,
  type FavoriteItemInput,
} from "../../domain/models";
import { favoriteGenresQ, favoriteInsightsQ, favoritesQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";

export const FEELING_LABEL: Record<FavoriteFeeling, string> = { like: "好き", dislike: "嫌い" };
/** 好き＝くすんだ赤、嫌い＝くすんだ青灰（どちらも落ち着いた色） */
export const FEELING_COLOR: Record<FavoriteFeeling, string> = { like: "#d99a9a", dislike: "#93a3bf" };
export const LEVEL_LABELS: Record<FavoriteFeeling, [string, string, string]> = {
  like: ["まあ好き", "好き", "大好き"],
  dislike: ["ちょっと苦手", "苦手", "無理"],
};

const NO_ITEMS: FavoriteItem[] = [];
const NO_INSIGHTS: FavoriteInsight[] = [];

/** 好きなもの・ジャンル・気づきの読み書きをまとめたもの */
export const useFavorites = () => {
  const store = useLifeStore();
  const items = useLive(favoritesQ);
  const genres = useLiveOr(favoriteGenresQ, DEFAULT_FAVORITE_GENRES);
  const insights = useLiveOr(favoriteInsightsQ, NO_INSIGHTS);
  const { saving, error, run } = useSaving();

  const save = (id: string | null, input: FavoriteItemInput): Promise<boolean> =>
    run(() => (id ? store.updateFavorite(id, input) : store.addFavorite(input)));
  const remove = (id: string): Promise<boolean> => run(() => store.deleteFavorite(id), "削除に失敗しました");
  const saveGenres = (next: FavoriteGenre[]): Promise<void> => store.changeFavoriteGenres(() => next);
  const addInsight = (text: string): Promise<void> => {
    const one: FavoriteInsight = { id: newId(), date: getTodayString(), text };
    return store.changeFavoriteInsights((list) => [one, ...list.filter((i) => i.id !== one.id)]);
  };
  const removeInsight = (id: string): Promise<void> => store.changeFavoriteInsights((list) => list.filter((i) => i.id !== id));

  return {
    items: items.data ?? NO_ITEMS,
    genres,
    insights,
    loading: items.loading,
    saving,
    error: error ?? (items.error ? "読み込みに失敗しました" : null),
    save,
    remove,
    saveGenres,
    addInsight,
    removeInsight,
  };
};
