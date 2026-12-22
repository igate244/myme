// src/components/hibi/SearchSheet.tsx — 日記を言葉とタグで探す
import React, { useMemo, useState } from "react";
import { searchDiary, tagCounts } from "../../domain/diary";
import { findPeople, namesOf, PERSON_CATEGORY_LABEL, type PersonCategory } from "../../domain/people";
import { usePeople } from "../people/usePeople";
import type { DiaryEntry } from "../../domain/models";
import AskPanel from "../ai/AskPanel";
import EntryView from "./EntryView";
import { BG_COLOR, LINE, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, inputStyle, chipStyle, secondaryButtonStyle } from "../uiStyles";

/** 探した言葉に色をつける（大文字小文字は区別しない） */
const Highlight: React.FC<{ text: string; words: string[] }> = ({ text, words }) => {
  if (words.length === 0) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} style={{ background: `${ACCENT}44`, color: TEXT_MAIN, borderRadius: 3, padding: "0 1px" }}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
};

const SearchSheet: React.FC<{ entries: DiaryEntry[]; onPick: (e: DiaryEntry) => void; onClose: () => void }> = ({ entries, onPick, onClose }) => {
  const [mode, setMode] = useState<"search" | "ask">("search");
  // 選んだ日記はこの上に重ねて出す（検索は下に残るので、戻ると言葉・しぼり込み・スクロールの位置もそのまま：2026-12-22）
  const [viewing, setViewing] = useState<DiaryEntry | null>(null);
  const [words, setWords] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  // 出てくる人の区分でしぼる（人間図鑑から取り込んだ人。2026-12-21）
  const [cat, setCat] = useState<PersonCategory | null>(null);
  const { book } = usePeople();
  const tags = useMemo(() => tagCounts(entries), [entries]);
  const hitWords = useMemo(() => words.trim().split(/\s+/).filter(Boolean), [words]);
  const results = useMemo(() => {
    if (!words.trim() && !tag && !cat) return [];
    const base = words.trim() || tag ? searchDiary(entries, words, tag) : entries;
    if (!cat) return base;
    const inCat = book.people.filter((p) => p.category === cat);
    const names = inCat.flatMap(namesOf);
    return base.filter((e) => names.some((n) => e.text.includes(n)) && findPeople(e.text, book.people, e.id, book.picks).some((h) => h.persons.some((p) => p.category === cat)));
  }, [entries, words, tag, cat, book]);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "calc(10px + env(safe-area-inset-top)) 14px 12px", borderBottom: `1px solid ${LINE}`, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button type="button" onClick={() => setMode("search")} style={chipStyle(mode === "search")}>言葉で検索</button>
          <button type="button" onClick={() => setMode("ask")} style={chipStyle(mode === "ask")}>AIに聞く</button>
          {mode === "ask" && <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", marginLeft: "auto" }}>閉じる</button>}
        </div>
        {mode === "search" && (
        <div style={{ display: "flex", gap: 8 }}>
          <input value={words} onChange={(e) => setWords(e.target.value)} placeholder="言葉で検索（スペースで区切ると全部ふくむもの）" autoFocus type="search" style={{ ...inputStyle, flex: 1 }} />
          <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none" }}>閉じる</button>
        </div>
        )}
        {mode === "search" && book.people.length > 0 && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
            {(["family", "work", "friend"] as const).map((c) => (
              <button key={c} type="button" onClick={() => setCat(cat === c ? null : c)} style={chipStyle(cat === c)}>
                👤 {PERSON_CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        )}
        {mode === "search" && tags.length > 0 && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
            {tags.map((t) => (
              <button key={t.tag} type="button" onClick={() => setTag(tag === t.tag ? null : t.tag)} style={chipStyle(tag === t.tag)}>
                #{t.tag} {t.count}
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px 24px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {mode === "ask" && (
          <AskPanel
            entries={entries}
            onPickDate={(d) => {
              const hit = entries.find((x) => x.date === d);
              if (hit) setViewing(hit);
            }}
          />
        )}
        {mode === "search" && (words.trim() || tag || cat) && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "0 0 10px" }}>{results.length}件</p>}
        {mode === "search" && results.slice(0, 200).map((e) => (
          <button key={e.id} type="button" onClick={() => setViewing(e)} style={{ display: "block", width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "10px 12px", marginBottom: 8, color: TEXT_MAIN }}>
            <span style={{ fontSize: "0.75rem", color: ACCENT, fontWeight: 700 }}>{e.date.replaceAll("-", "/")}</span>
            {/* 全文を出して、探した言葉に色をつける（2026-12-22） */}
            <span style={{ display: "block", fontSize: "0.9rem", color: TEXT_SUB, lineHeight: 1.7, marginTop: 2, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              <Highlight text={e.text} words={hitWords} />
            </span>
          </button>
        ))}
        {mode === "search" && results.length > 200 && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>多いので新しい200件だけ出してる。言葉を足して絞ってね。</p>}
      </div>
      {viewing && <EntryView entry={viewing} onClose={() => setViewing(null)} onOpenDay={() => onPick(viewing)} />}
    </div>
  );
};

export default SearchSheet;
