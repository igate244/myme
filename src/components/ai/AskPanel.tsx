// src/components/ai/AskPanel.tsx — 「日記に聞く」（Gemini）。検索の画面の中で切りかえて使う（2026-12-20）
//
// まず質問から探す言葉だけを Gemini に出してもらい（日記は送らない）、その言葉で日記を絞ってから、絞った分だけを渡して答えてもらう。
// 2,900件全部を毎回送ると重くて高いので。
import React, { useState } from "react";
import type { DiaryEntry } from "../../domain/models";
import { askDiary, wordsHint, type AskResult } from "../../domain/aiDiary";
import { dayNote, withDayNotes } from "../../domain/dailyInput";
import { askWithIndex, indexCoverage } from "../../domain/diaryIndex";
import { finishedByDate } from "../../domain/readingLog";
import { buildSelfContext } from "../../domain/selfAsk";
import { emptySelfQA } from "../../domain/selfQA";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { loadCachedRatings } from "../../infrastructure/bodyRemote";
import { dailyInputsQ, diaryIndexQ, peopleQ, readingLogQ, selfQAQ } from "../../store/queries";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import RichText from "./RichText";
import { getTodayString } from "../../utils/dateUtils";
import { inputStyle, primaryButtonStyle, chipStyle, errorTextStyle, LINE, SURFACE, TEXT_SUB, TEXT_MUTED } from "../uiStyles";

const AskPanel: React.FC<{ entries: DiaryEntry[]; onPickDate: (date: string) => void }> = ({ entries, onPickDate }) => {
  const store = useLifeStore();
  const { key, loaded } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (): Promise<void> => {
    if (!q.trim() || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const ask = (parts: Parameters<typeof askGemini>[1], opts?: Parameters<typeof askGemini>[2]): Promise<string> => askGemini(key, parts, opts);
      // その日のインプット・調子も一緒に読ませる。日記の要約（索引）が6割以上あれば、要約で日を選んでから本文を読む2段階で聞く（2026-12-20 夜）
      const [idx, inputs, rl, qa, pb] = await Promise.all([
        store.get(diaryIndexQ).catch(() => ({})),
        store.get(dailyInputsQ).catch(() => ({})),
        store.get(readingLogQ).catch(() => ({ books: [] })),
        store.get(selfQAQ).catch(() => emptySelfQA()),
        store.get(peopleQ).catch(() => ({ people: [], relations: [] })),
      ]);
      const ratings = loadCachedRatings();
      const reading = finishedByDate(rl.books);
      // 日記にないこと（好きな本など）は、じぶん・好きなもの・読書記録から答えられるように、軽い資料も渡す
      const context = buildSelfContext({
        today: getTodayString(),
        profile: null,
        qa,
        books: rl.books,
        readingByDate: reading,
        inputs,
        ratings,
        body: [],
        todos: [],
        buckets: [],
        letters: [],
        lifeLogs: [],
        strategies: [],
        family: [],
        people: pb.people,
      }).slice(0, 15000);
      const plus = withDayNotes(entries, inputs, ratings, reading);
      const today = getTodayString();
      if (indexCoverage(entries, idx) >= 0.6) {
        const notes: Record<string, string> = {};
        for (const d of new Set([...Object.keys(inputs), ...Object.keys(ratings), ...Object.keys(reading)])) {
          const n = dayNote(d, inputs, ratings, reading);
          if (n) notes[d] = n;
        }
        setResult(await askWithIndex(ask, q.trim(), plus, idx, today, { words: wordsHint(words), dayNotes: notes, context }));
      } else {
        setResult(await askDiary(ask, q.trim(), plus, today, words, context));
      }
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく聞けなかった");
    } finally {
      setBusy(false);
    }
  };

  if (loaded && !key) {
    return <p style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>日記に聞くには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void run();
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="例：初めて自転車に乗れたのいつ？" autoFocus style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
        <button type="submit" disabled={busy || !q.trim()} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px" }}>
          {busy ? "考え中" : "聞く"}
        </button>
      </form>
      {error && <p style={errorTextStyle}>{error}</p>}
      {busy && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>日記を読んでいます…</p>}
      {result && (
        <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "12px 14px" }}>
          <RichText text={result.answer} size="0.95rem" />
          {result.dates.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {result.dates.map((d) => (
                <button key={d} type="button" onClick={() => onPickDate(d)} style={chipStyle(false)}>
                  {d.replaceAll("-", "/")}の日記
                </button>
              ))}
            </div>
          )}
          {result.searched > 0 && <p style={{ margin: "8px 0 0", fontSize: "0.7rem", color: TEXT_MUTED }}>{result.searched}件の日記と、自分の説明書・読書記録から答えたよ</p>}
        </div>
      )}
    </div>
  );
};

export default AskPanel;
