// src/components/favorites/common.tsx — 好きなもので共通に使う言葉・色・データ操作
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import {
  DEFAULT_FAVORITE_GENRES,
  type FavoriteFeeling,
  type FavoriteGenre,
  type FavoriteInsight,
  type FavoriteItem,
  type FavoriteItemInput,
} from "../../domain/models";
import { newId } from "../../utils/id";

export const FEELING_LABEL: Record<FavoriteFeeling, string> = { like: "好き", dislike: "嫌い" };
/** 好き＝くすんだ赤、嫌い＝くすんだ青灰（どちらも落ち着いた色） */
export const FEELING_COLOR: Record<FavoriteFeeling, string> = { like: "#d99a9a", dislike: "#93a3bf" };
export const LEVEL_LABELS: Record<FavoriteFeeling, [string, string, string]> = {
  like: ["まあ好き", "好き", "大好き"],
  dislike: ["ちょっと苦手", "苦手", "無理"],
};

const todayString = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** 好きなもの・ジャンル・気づきの読み書きをまとめたもの */
export const useFavorites = () => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [genres, setGenres] = useState<FavoriteGenre[]>(DEFAULT_FAVORITE_GENRES);
  const [insights, setInsights] = useState<FavoriteInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([store.getFavorites(user.uid), store.getFavoriteGenres(), store.getFavoriteInsights()])
      .then(([rows, g, ins]) => {
        if (cancelled) return;
        setItems(rows);
        setGenres(g);
        setInsights(ins);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!cancelled) setError("読み込みに失敗しました");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, store]);

  const save = useCallback(
    async (id: string | null, input: FavoriteItemInput): Promise<boolean> => {
      if (!user) return false;
      setSaving(true);
      setError(null);
      try {
        if (id) {
          const updated = await store.updateFavorite(user.uid, id, input);
          setItems((prev) => [updated, ...prev.filter((i) => i.id !== id)]);
        } else {
          const added = await store.addFavorite(user.uid, input);
          setItems((prev) => [added, ...prev]);
        }
        return true;
      } catch (e) {
        console.error(e);
        setError("保存に失敗しました");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [user, store],
  );

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      if (!user) return false;
      try {
        await store.deleteFavorite(user.uid, id);
        setItems((prev) => prev.filter((i) => i.id !== id));
        return true;
      } catch (e) {
        console.error(e);
        setError("削除に失敗しました");
        return false;
      }
    },
    [user, store],
  );

  const saveGenres = useCallback(
    async (next: FavoriteGenre[]) => {
      await store.saveFavoriteGenres(next);
      setGenres(next);
    },
    [store],
  );

  const addInsight = useCallback(
    async (text: string) => {
      const next = [{ id: newId(), date: todayString(), text }, ...insights];
      await store.saveFavoriteInsights(next);
      setInsights(next);
    },
    [store, insights],
  );

  const removeInsight = useCallback(
    async (id: string) => {
      const next = insights.filter((i) => i.id !== id);
      await store.saveFavoriteInsights(next);
      setInsights(next);
    },
    [store, insights],
  );

  return { items, genres, insights, loading, saving, error, save, remove, saveGenres, addInsight, removeInsight };
};
