// src/components/hibi/useDiary.ts — 日記の読み書き
import { useMemo } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { diaryQ } from "../../store/queries";
import { useLive } from "../../store/useLive";

const NONE: DiaryEntry[] = [];

export const useDiary = () => {
  const store = useLifeStore();
  const live = useLive(diaryQ);
  const actions = useMemo(
    () => ({
      save: (entry: DiaryEntry, previousDate?: string) => store.saveDiaryEntry(entry, previousDate),
      remove: (entry: DiaryEntry) => store.deleteDiaryEntry(entry),
      importAll: (list: DiaryEntry[]) => store.importDiary(list),
      attachPhotos: (byDate: Map<string, string[]>) => store.attachDiaryPhotos(byDate),
    }),
    [store],
  );
  return { entries: live.data ?? NONE, loaded: !live.loading, error: live.error ? "日記を読み込めませんでした" : null, retry: live.retry, ...actions };
};
