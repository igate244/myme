// src/components/hibi/useDiary.ts — 日記の読み書き
import { useCallback, useEffect, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";

export const useDiary = () => {
  const store = useLifeStore();
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setEntries(await store.getDiary());
      setError(null);
    } catch (e) {
      console.error(e);
      setError("日記を読み込めませんでした");
    } finally {
      setLoaded(true);
    }
  }, [store]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (entry: DiaryEntry, previousDate?: string) => {
      await store.saveDiaryEntry(entry, previousDate);
      setEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt));
    },
    [store],
  );

  const remove = useCallback(
    async (entry: DiaryEntry) => {
      await store.deleteDiaryEntry(entry);
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    },
    [store],
  );

  const importAll = useCallback(
    async (list: DiaryEntry[]) => {
      const result = await store.importDiary(list);
      await reload();
      return result;
    },
    [store, reload],
  );

  const attachPhotos = useCallback((byDate: Map<string, string[]>) => store.attachDiaryPhotos(byDate), [store]);

  return { entries, loaded, error, reload, save, remove, importAll, attachPhotos };
};
