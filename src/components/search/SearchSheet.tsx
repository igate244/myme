// src/components/search/SearchSheet.tsx — 全部まとめて検索（2026-12-25。前は日記だけの検索だった）
//
// 「すべて」は種類ごとに少しずつ、種類を選ぶとその分を全部出す。日記の「検索」から来たときは日記を選んだ状態で開く。
// 日記は、選ぶとこの上に重ねて出す（戻ると言葉・しぼり込み・スクロールの位置もそのまま：2026-12-22）。
// ほかは、そのタブへ移ってその1件を開く。もう一度検索を開くと、前の言葉のまま続きから。
import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import { searchDiary, tagCounts } from "../../domain/diary";
import { findPeople, namesOf, PERSON_CATEGORY_LABEL, type PersonCategory } from "../../domain/people";
import { SEARCH_KINDS, findDocs, snippet, splitHits, wordsOf, type HitTarget, type SearchDoc, type SearchKind, type WordMode } from "../../domain/search";
import type { DiaryEntry } from "../../domain/models";
import AskPanel from "../ai/AskPanel";
import EntryView from "../hibi/EntryView";
import { useDiary } from "../hibi/useDiary";
import { usePeople } from "../people/usePeople";
import type { SearchTab } from "./openSearch";
import { useSearchDocs } from "./useSearchDocs";
import { BG_COLOR, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, inputStyle, chipStyle, errorTextStyle, secondaryButtonStyle } from "../uiStyles";

/** 「すべて」で種類ごとに出す数 */
const FEW = 3;
const MANY = 200;

/** 探した言葉に色をつける */
const Highlight: React.FC<{ text: string; words: string[] }> = ({ text, words }) => (
  <>
    {splitHits(text, words).map((p, i) =>
      p.hit ? (
        <mark key={i} style={{ background: `${ACCENT}44`, color: TEXT_MAIN, borderRadius: 3, padding: "0 1px" }}>
          {p.text}
        </mark>
      ) : (
        p.text
      ),
    )}
  </>
);

const rowStyle: React.CSSProperties = { display: "block", width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "10px 12px", marginBottom: 8, color: TEXT_MAIN };
const wrap: React.CSSProperties = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" };
const slash = (d: string): string => d.replaceAll("-", "/");

const DiaryRow: React.FC<{ entry: DiaryEntry; words: string[]; short: boolean; onOpen: () => void }> = ({ entry: e, words, short, onOpen }) => (
  <button type="button" onClick={onOpen} style={rowStyle}>
    <span style={{ fontSize: "0.75rem", color: ACCENT, fontWeight: 700 }}>{slash(e.date)}</span>
    {/* 日記だけを見ているときは全文（2026-12-22 本人の指定）。「すべて」では当たった所のまわりだけ */}
    <span style={{ display: "block", fontSize: "0.9rem", color: TEXT_SUB, lineHeight: 1.7, marginTop: 2, ...wrap }}>
      <Highlight text={short ? snippet(e.text, words) : e.text} words={words} />
    </span>
  </button>
);

const DocRow: React.FC<{ doc: SearchDoc; words: string[]; onOpen: () => void }> = ({ doc: d, words, onOpen }) => (
  <button type="button" onClick={onOpen} style={{ ...rowStyle, opacity: d.done ? 0.65 : 1 }}>
    <span style={{ display: "flex", gap: 8, fontSize: "0.72rem", color: TEXT_MUTED }}>
      <span style={{ color: ACCENT, fontWeight: 700 }}>{d.label}</span>
      {d.date && <span>{slash(d.date)}</span>}
    </span>
    <span style={{ display: "block", fontSize: "0.9rem", lineHeight: 1.6, marginTop: 2, ...wrap }}>
      <Highlight text={snippet(d.title, words, 40, 160)} words={words} />
    </span>
    {d.body && (
      <span style={{ display: "block", fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.6, marginTop: 2, ...wrap }}>
        <Highlight text={snippet(d.body, words)} words={words} />
      </span>
    )}
  </button>
);

type Props = {
  start: { words: string; tab: SearchTab; how?: WordMode };
  onClose: () => void;
  onGo: (target: HitTarget, state: { words: string; tab: SearchTab; how: WordMode }) => void;
};

const SearchSheet: React.FC<Props> = ({ start, onClose, onGo }) => {
  const { entries } = useDiary();
  const { docs, loading, error } = useSearchDocs();
  const [mode, setMode] = useState<"search" | "ask">("search");
  const [viewing, setViewing] = useState<DiaryEntry | null>(null);
  const [query, setQuery] = useState(start.words);
  const [tab, setTab] = useState<SearchTab>(start.tab);
  // 全部ふくむ（AND）／どれかふくむ（OR）
  const [how, setHow] = useState<WordMode>(start.how ?? "all");
  // 日記だけのしぼり込み：タグと、出てくる人の区分（人間図鑑から取り込んだ人。2026-12-21）
  const [tag, setTag] = useState<string | null>(null);
  const [cat, setCat] = useState<PersonCategory | null>(null);
  const { book } = usePeople();
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useDeferredValue(query); // 打っている間は入力を先に、結果はあとから
  const words = useMemo(() => wordsOf(typed), [typed]);
  const tags = useMemo(() => tagCounts(entries), [entries]);
  const diaryTab = tab === "diary";

  const diaryHits = useMemo(() => {
    const byTag = diaryTab ? tag : null;
    const byCat = diaryTab ? cat : null;
    if (words.length === 0 && !byTag && !byCat) return [];
    const base = words.length || byTag ? searchDiary(entries, typed, byTag, how) : entries;
    if (!byCat) return base;
    const inCat = book.people.filter((p) => p.category === byCat).flatMap(namesOf);
    return base.filter((e) => inCat.some((n) => e.text.includes(n)) && findPeople(e.text, book.people, e.id, book.picks).some((h) => h.persons.some((p) => p.category === byCat)));
  }, [entries, words, typed, tag, cat, diaryTab, book, how]);
  const docHits = useMemo(() => findDocs(docs, words, how), [docs, words, how]);
  const ofKind = (k: SearchKind): SearchDoc[] => docHits.filter((d) => d.kind === k);
  // 日記のしぼり込み（タグ・人）のときは、本と「インプット」は混ぜない
  const extraDiary = diaryTab && (tag || cat) ? [] : ofKind("diary");
  const count = (k: SearchKind): number => (k === "diary" ? diaryHits.length + extraDiary.length : ofKind(k).length);
  const total = SEARCH_KINDS.reduce((n, k) => n + count(k.id), 0);
  const asked = words.length > 0 || (diaryTab && Boolean(tag || cat));

  const go = (target: HitTarget): void => onGo(target, { words: query, tab, how });
  const pickHow = (h: WordMode): void => {
    setHow(h);
    listRef.current?.scrollTo({ top: 0 });
  };
  /** 2つ以上の言葉を「全部」で探して見つからないとき、「どれか」に切りかえる近道 */
  const tryAny =
    how === "all" && words.length > 1 ? (
      <button type="button" onClick={() => pickHow("any")} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.8rem", padding: "6px 0", display: "block" }}>
        どれかをふくむもの（OR）で探す ›
      </button>
    ) : null;
  const pickTab = (t: SearchTab): void => {
    setTab(t);
    listRef.current?.scrollTo({ top: 0 });
  };

  const rows = (k: SearchKind, limit: number, short: boolean): React.ReactNode => (
    <>
      {k === "diary" && diaryHits.slice(0, limit).map((e) => <DiaryRow key={e.id} entry={e} words={words} short={short} onOpen={() => setViewing(e)} />)}
      {(k === "diary" ? extraDiary.slice(0, Math.max(short ? 1 : MANY, limit - diaryHits.length)) : ofKind(k).slice(0, limit)).map((d) => (
        <DocRow key={d.key} doc={d} words={words} onOpen={() => go(d.target)} />
      ))}
    </>
  );

  return (
    <div role="dialog" aria-label="検索" style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "calc(10px + env(safe-area-inset-top)) 14px 12px", borderBottom: `1px solid ${LINE}`, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button type="button" onClick={() => setMode("search")} style={chipStyle(mode === "search")}>言葉で検索</button>
          <button type="button" onClick={() => setMode("ask")} style={chipStyle(mode === "ask")}>日記についてAIに聞く</button>
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", marginLeft: "auto", padding: "8px 4px" }}>閉じる</button>
        </div>
        {mode === "search" && (
          <>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="言葉（スペースで区切れる）" aria-label="探す言葉" autoFocus type="search" enterKeyHint="search" onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()} style={{ ...inputStyle, width: "100%" }} />
            <div role="radiogroup" aria-label="言葉の組み合わせ方" style={{ display: "flex", border: `1px solid ${LINE_2}`, borderRadius: 10, overflow: "hidden" }}>
              {(
                [
                  ["all", "AND", "全部ふくむ"],
                  ["any", "OR", "どれかふくむ"],
                ] as const
              ).map(([id, name, label]) => (
                <button key={id} type="button" role="radio" aria-checked={how === id} onClick={() => pickHow(id)} style={{ flex: 1, minWidth: 0, border: "none", padding: "8px 4px", fontSize: "0.8rem", whiteSpace: "nowrap", background: how === id ? `${ACCENT}26` : "transparent", color: how === id ? ACCENT : TEXT_MUTED, fontWeight: how === id ? 700 : 500 }}>
                  {name}<span style={{ fontSize: "0.72rem", marginLeft: 6 }}>{label}</span>
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 5, overflowX: "auto", scrollbarWidth: "none", margin: "0 -14px", padding: "0 14px" }}>
              {[{ id: "all" as const, label: "すべて" }, ...SEARCH_KINDS].map((k) => (
                <button key={k.id} type="button" onClick={() => pickTab(k.id)} style={{ ...chipStyle(tab === k.id), flexShrink: 0, padding: "5px 9px", opacity: words.length > 0 && k.id !== "all" && tab !== k.id && count(k.id) === 0 ? 0.45 : 1 }}>
                  {k.label}
                  {words.length > 0 && k.id !== "all" && count(k.id) > 0 && <span style={{ opacity: 0.75, marginLeft: 3, fontSize: "0.7rem" }}>{count(k.id)}</span>}
                </button>
              ))}
            </div>
            {diaryTab && (book.people.length > 0 || tags.length > 0) && (
              <div style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", margin: "0 -14px", padding: "0 14px" }}>
                {book.people.length > 0 &&
                  (["family", "work", "friend"] as const).map((c) => (
                    <button key={c} type="button" onClick={() => setCat(cat === c ? null : c)} style={{ ...chipStyle(cat === c), flexShrink: 0 }}>
                      👤 {PERSON_CATEGORY_LABEL[c]}
                    </button>
                  ))}
                {tags.map((t) => (
                  <button key={t.tag} type="button" onClick={() => setTag(tag === t.tag ? null : t.tag)} style={{ ...chipStyle(tag === t.tag), flexShrink: 0 }}>
                    #{t.tag} {t.count}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: "12px 14px 24px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {mode === "ask" ? (
          <AskPanel
            entries={entries}
            onPickDate={(d) => {
              const hit = entries.find((x) => x.date === d);
              if (hit) setViewing(hit);
            }}
          />
        ) : (
          <>
            {error && <p style={errorTextStyle}>読み込めなかった記録があるので、出てこないものがあるかも</p>}
            {!asked ? (
              <p style={{ fontSize: "0.82rem", color: TEXT_MUTED, lineHeight: 1.8, margin: "4px 2px" }}>ToDo・日記・年表・VISION・知る・遺すを、まとめて探せる。<br />言葉が2つ以上のとき、ANDは全部ふくむもの、ORはどれか1つでもふくむものが出る。</p>
            ) : tab === "all" ? (
              total === 0 ? (
                <div style={{ fontSize: "0.85rem", color: TEXT_MUTED }}>
                  {loading ? "読み込み中…" : "見つからなかった"}
                  {!loading && tryAny}
                </div>
              ) : (
                SEARCH_KINDS.filter((k) => count(k.id) > 0).map((k) => (
                  <section key={k.id} aria-label={k.label} style={{ marginBottom: 14 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "0 2px 6px" }}>
                      <span style={{ fontSize: "0.85rem", fontWeight: 700, color: TEXT_MAIN }}>{k.label}</span>
                      <span style={{ fontSize: "0.75rem", color: TEXT_MUTED }}>{count(k.id).toLocaleString()}件</span>
                      {count(k.id) > FEW && (
                        <button type="button" onClick={() => pickTab(k.id)} style={{ marginLeft: "auto", background: "transparent", border: "none", color: ACCENT, fontSize: "0.78rem", padding: "4px 0" }}>
                          全部見る ›
                        </button>
                      )}
                    </div>
                    {rows(k.id, FEW, true)}
                  </section>
                ))
              )
            ) : (
              <>
                <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "0 0 10px" }}>
                  {count(tab) === 0 ? (loading ? "読み込み中…" : "ここには見つからなかった") : `${count(tab).toLocaleString()}件`}
                  {count(tab) === 0 && total > 0 && (
                    <button type="button" onClick={() => pickTab("all")} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.78rem", padding: "4px 8px" }}>
                      ほかに{total.toLocaleString()}件ある ›
                    </button>
                  )}
                </p>
                {count(tab) === 0 && total === 0 && !loading && tryAny}
                {rows(tab, MANY, false)}
                {count(tab) > MANY && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>多いので{MANY}件だけ出してる。{how === "any" && words.length > 1 ? "AND（全部ふくむ）にすると絞れるよ。" : "言葉を足して絞ってね。"}</p>}
              </>
            )}
          </>
        )}
      </div>
      {viewing && <EntryView entry={viewing} onClose={() => setViewing(null)} onOpenDay={() => go({ type: "day", id: viewing.date })} />}
    </div>
  );
};

export default SearchSheet;
