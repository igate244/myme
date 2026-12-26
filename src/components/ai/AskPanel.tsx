// src/components/ai/AskPanel.tsx — 検索の画面の中の「AIに聞く」（2026-12-20 は「日記に聞く」。2026-12-26 から全部の記録に、続けて聞ける）
// 聞き方は「自分についてAIに聞く」のふつうと同じ（domain/selfAsk.ts）。ここの答えは控えに残さない（検索を閉じるまで）。
import React, { useEffect, useRef, useState } from "react";
import { GeminiError } from "../../infrastructure/gemini";
import { AiBubble, AiTurn, UserBubble, type ShownTurn } from "./AskTurn";
import { yenText } from "./AskNotes";
import { useAsk } from "./useAsk";
import { inputStyle, primaryButtonStyle, chipStyle, errorTextStyle, ACCENT, TEXT_SUB, TEXT_MUTED } from "../uiStyles";

const EXAMPLES = ["夏の旅行でいくら使った？", "出費が多かった月、何があった？", "調子がいい日はよく眠れてる？"];

const AskPanel: React.FC<{ onPickDate: (date: string) => void }> = ({ onPickDate }) => {
  const ask = useAsk();
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<ShownTurn[]>([]);
  const [pendingQ, setPendingQ] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = pendingQ !== null;
  // 新しい質問の吹き出しが見える所まで動かす（答えは上から読めるように、下までは送らない）
  const lastRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pendingQ) lastRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [pendingQ]);

  const run = async (question: string): Promise<void> => {
    const text = question.trim();
    if (!text || busy || !ask.ready) return;
    setPendingQ(text);
    setQ("");
    setError(null);
    try {
      const { result, usage, estimate } = await ask.run(text, "normal", turns);
      setTurns((cur) => [...cur, { ...result, q: text, usage, estimate }]);
    } catch (e) {
      console.error(e);
      setQ(text);
      setError(e instanceof GeminiError ? e.message : "うまく聞けなかった");
    } finally {
      setPendingQ(null);
    }
  };

  if (ask.keyLoaded && !ask.key) {
    return <p style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>AIに聞くには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>;
  }

  const more = turns.length > 0;
  const yen = ask.estimate("normal", turns);
  const spent = turns.reduce((n, t) => n + (t.usage?.yen ?? 0), 0);
  const off = busy || !q.trim() || !ask.ready;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {turns.map((t, i) => (
        <div key={i} ref={!busy && i === turns.length - 1 ? lastRef : undefined} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <AiTurn turn={t} onPickDate={onPickDate} onChoose={!busy && i === turns.length - 1 ? (c) => void run(c) : undefined} />
        </div>
      ))}
      {pendingQ && (
        <div ref={lastRef} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <UserBubble text={pendingQ} />
          <AiBubble>
            <span style={{ fontSize: "0.86rem", color: TEXT_MUTED }}>記録を選んで、読んでいます…</span>
          </AiBubble>
        </div>
      )}
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void run(q);
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={more ? "続けて聞く" : "日記・お金・読書・体のこと、何でも"} aria-label="AIに聞くこと" autoFocus style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
        <button type="submit" disabled={off} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px", opacity: off ? 0.5 : 1 }}>
          {busy ? "考え中" : "聞く"}
        </button>
      </form>
      {(error ?? ask.error) && <p style={errorTextStyle}>{error ?? ask.error}</p>}
      {!busy && !more && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => setQ(x)} style={{ ...chipStyle(false), color: TEXT_SUB }}>
              {x}
            </button>
          ))}
        </div>
      )}
      {!busy && (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <p style={{ margin: 0, flex: 1, fontSize: "0.72rem", color: TEXT_MUTED }}>
            {ask.ready ? `${more ? "続き" : "1回"} 約${yen}円${more && spent ? `（ここまで 約${yenText(spent)}円）` : ""}` : ask.error ? "" : "記録を読み込み中…"}
          </p>
          {more && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
              style={{ ...chipStyle(false), color: ACCENT }}
            >
              新しく聞く
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AskPanel;
