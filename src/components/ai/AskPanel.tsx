// src/components/ai/AskPanel.tsx — 検索の画面の中の「AIに聞く」（2026-12-20 は「日記に聞く」。2026-12-26 から全部の記録に聞ける）
// 聞き方は「自分についてAIに聞く」のふつうと同じ（domain/selfAsk.ts）。ここの答えは控えに残さない。
import React, { useState } from "react";
import { GeminiError } from "../../infrastructure/gemini";
import AskNotes from "./AskNotes";
import RichText from "./RichText";
import { useAsk, type Asked } from "./useAsk";
import { inputStyle, primaryButtonStyle, chipStyle, errorTextStyle, LINE, SURFACE, TEXT_SUB, TEXT_MUTED } from "../uiStyles";

const EXAMPLES = ["夏の旅行でいくら使った？", "出費が多かった月、何があった？", "調子がいい日はよく眠れてる？"];

const AskPanel: React.FC<{ onPickDate: (date: string) => void }> = ({ onPickDate }) => {
  const ask = useAsk();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (): Promise<void> => {
    if (!q.trim() || busy || !ask.ready) return;
    setBusy(true);
    setError(null);
    setAsked(null);
    try {
      setAsked(await ask.run(q.trim(), "normal"));
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく聞けなかった");
    } finally {
      setBusy(false);
    }
  };

  if (ask.keyLoaded && !ask.key) {
    return <p style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>AIに聞くには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>;
  }

  const result = asked?.result;
  const yen = ask.estimate("normal");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void run();
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="日記・お金・読書・体のこと、何でも" aria-label="AIに聞くこと" autoFocus style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
        <button type="submit" disabled={busy || !q.trim() || !ask.ready} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px", opacity: busy || !q.trim() || !ask.ready ? 0.5 : 1 }}>
          {busy ? "考え中" : "聞く"}
        </button>
      </form>
      {(error ?? ask.error) && <p style={errorTextStyle}>{error ?? ask.error}</p>}
      {busy && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>記録を選んで、読んでいます…</p>}
      {!busy && !result && (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {EXAMPLES.map((x) => (
              <button key={x} type="button" onClick={() => setQ(x)} style={{ ...chipStyle(false), color: TEXT_SUB }}>
                {x}
              </button>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: "0.72rem", color: TEXT_MUTED }}>{ask.ready ? `1回 約${yen}円` : ask.error ? "" : "記録を読み込み中…"}</p>
        </>
      )}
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
          <AskNotes answer={result} usage={asked?.usage} estimate={asked?.estimate} />
        </div>
      )}
    </div>
  );
};

export default AskPanel;
