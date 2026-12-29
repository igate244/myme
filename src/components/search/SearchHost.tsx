// src/components/search/SearchHost.tsx — 検索の画面を、どのタブの上にも出す。選んだものは、そのタブへ移って開く
import React, { useEffect, useState } from "react";
import type { HitTarget, WordMode } from "../../domain/search";
import { useBackClose } from "../../hooks/useBackClose";
import { setHibiDate, setTarget, type OpenFn } from "../../navigation";
import type { View } from "../../views";
import SearchSheet from "./SearchSheet";
import { onSearchOpen, type SearchTab } from "./openSearch";

const PLACE: Record<HitTarget["type"], [View, string?]> = {
  todo: ["todo"],
  day: ["hibi"],
  life: ["timeline"],
  growth: ["timeline"],
  work: ["timeline"],
  bucket: ["korekara"],
  question: ["jibun"],
  liked: ["jibun"],
  dislike: ["jibun"],
  truth: ["jibun"],
  quote: ["jibun"],
  values: ["jibun"],
  summary: ["jibun"],
  letter: ["jibun", "legacy"],
  profile: ["jibun", "profile"],
};

const RESUME_MS = 10 * 60_000;

const SearchHost: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const [tab, setTab] = useState<SearchTab | null>(null);
  // 選んだものを見に行ったあと、しばらくのうちにもう一度検索を開いたら続きから
  const [resume, setResume] = useState<{ words: string; tab: SearchTab; how: WordMode; at: number } | null>(null);
  useEffect(
    () =>
      onSearchOpen((t) => {
        setResume((r) => (r && Date.now() - r.at < RESUME_MS ? r : null));
        setTab(t);
      }),
    [],
  );
  const close = (): void => {
    setTab(null);
    setResume(null);
  };
  useBackClose(tab !== null, close);
  if (tab === null) return null;
  return (
    <SearchSheet
      start={resume ?? { words: "", tab }}
      onClose={close}
      onGo={(target, state) => {
        setTab(null);
        setResume({ ...state, at: Date.now() });
        // 検索を閉じる「戻る」が済んでから移る
        setTimeout(() => {
          if (target.type === "day") setHibiDate(target.id);
          else setTarget(target);
          const [view, sub] = PLACE[target.type];
          onOpen(view, sub);
        }, 60);
      }}
    />
  );
};

export default SearchHost;
