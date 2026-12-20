// src/components/ai/AskPanel.tsx — 「日記に聞く」（Gemini）。検索の画面の中で切りかえて使う（2026-12-20）
//
// まず質問から探す言葉だけを Gemini に出してもらい（日記は送らない）、その言葉で日記を絞ってから、絞った分だけを渡して答えてもらう。
// 2,900件全部を毎回送ると重くて高いので。
import React, { useState } from "react";
import type { DiaryEntry } from "../../domain/models";
import { askDiary, type AskResult } from "../../domain/aiDiary";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { todayString } from "../strategy/common";
import { inputStyle, primaryButtonStyle, chipStyle, errorTextStyle, LINE, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED } from "../uiStyles";

const AskPanel: React.FC<{ entries: DiaryEntry[]; onPickDate: (date: string) => void }> = ({ entries, onPickDate }) => {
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
      setResult(await askDiary((parts, opts) => askGemini(key, parts, opts), q.trim(), entries, todayString(), words));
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
          <p style={{ margin: 0, fontSize: "0.95rem", color: TEXT_MAIN, lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{result.answer}</p>
          {result.dates.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {result.dates.map((d) => (
                <button key={d} type="button" onClick={() => onPickDate(d)} style={chipStyle(false)}>
                  {d.replaceAll("-", "/")}の日記
                </button>
              ))}
            </div>
          )}
          {result.searched > 0 && <p style={{ margin: "8px 0 0", fontSize: "0.7rem", color: TEXT_MUTED }}>{result.searched}件の日記から答えたよ</p>}
        </div>
      )}
    </div>
  );
};

export default AskPanel;
