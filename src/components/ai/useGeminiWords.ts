// src/components/ai/useGeminiWords.ts — 声で日記の単語帳（名前や地名の書き方）。自分で足した言葉＋家族と人の名前（自動）
import { useCallback, useMemo } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { FamilyMember } from "../../domain/models";
import { peopleWords } from "../../domain/people";
import { familyMembersQ, geminiWordsQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { usePeople } from "../people/usePeople";

const NO_WORDS: string[] = [];
const NO_MEMBERS: FamilyMember[] = [];

export const useGeminiWords = (): { words: string[]; family: string[]; all: string[]; save: (w: string[]) => Promise<void> } => {
  const store = useLifeStore();
  const { book } = usePeople();
  const words = useLiveOr(geminiWordsQ, NO_WORDS);
  const members = useLiveOr(familyMembersQ, NO_MEMBERS);
  const save = useCallback((w: string[]) => store.changeGeminiWords(() => [...new Set(w.map((x) => x.trim()).filter(Boolean))]), [store]);
  return useMemo(() => {
    const family = members.map((m) => m.name.trim()).filter(Boolean);
    // 人間図鑑から取り込んだ人も「名前（よみ）：関係」で渡す（単語帳に同じ書き方があればそちらが先）
    const bare = (w: string): string => w.replace(/（.*$|：.*$/, "");
    const mine = new Set([...family, ...words].map(bare));
    const fromPeople = peopleWords(book.people).filter((w) => !mine.has(bare(w)));
    return { words, family, all: [...new Set([...family, ...words, ...fromPeople])], save };
  }, [words, members, book, save]);
};
