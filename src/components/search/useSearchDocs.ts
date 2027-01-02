// src/components/search/useSearchDocs.ts — 検索で見る記録を集める（日記の本文は useDiary から別に見る）
import { useMemo } from "react";
import { buildDocs, type SearchDoc } from "../../domain/search";
import { emptySelfQA } from "../../domain/selfQA";
import { bucketListQ, dailyInputsQ, favoritesQ, growthLogsQ, legaciesQ, lifeLogsQ, likesQ, profileQ, readingLogQ, selfQAQ, strategiesQ, todosQ, worksQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useFamily } from "../kiroku/useFamily";

const EMPTY_QA = emptySelfQA();

export const useSearchDocs = (): { docs: SearchDoc[]; loading: boolean; error: boolean } => {
  const { people } = useFamily();
  const todos = useLive(todosQ);
  const life = useLive(lifeLogsQ);
  const growth = useLive(growthLogsQ);
  const works = useLive(worksQ);
  const buckets = useLive(bucketListQ);
  const letters = useLive(legaciesQ);
  const qa = useLive(selfQAQ);
  const likes = useLive(likesQ);
  const favorites = useLive(favoritesQ);
  const strategies = useLive(strategiesQ);
  const profile = useLive(profileQ);
  const inputs = useLive(dailyInputsQ);
  const books = useLive(readingLogQ);
  const all = [todos, life, growth, works, buckets, letters, qa, likes, favorites, strategies, profile, inputs, books];
  const docs = useMemo(
    () =>
      buildDocs({
        todos: todos.data ?? [],
        life: life.data ?? [],
        growth: growth.data ?? [],
        works: works.data ?? [],
        people,
        buckets: buckets.data ?? [],
        letters: letters.data ?? [],
        qa: qa.data ?? EMPTY_QA,
        likes: likes.data,
        favorites: favorites.data ?? [],
        strategies: strategies.data ?? [],
        profile: profile.data ?? null,
        inputs: inputs.data ?? {},
        books: books.data?.books ?? [],
      }),
    [todos.data, life.data, growth.data, works.data, people, buckets.data, letters.data, qa.data, likes.data, favorites.data, strategies.data, profile.data, inputs.data, books.data],
  );
  return { docs, loading: all.some((l) => l.loading), error: all.some((l) => l.error) };
};
