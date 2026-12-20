// src/components/ai/WordBook.tsx — 単語帳：声で日記で名前や地名を正しい漢字にするための言葉（2026-12-20）
// 家族の名前は家族の一覧から自動で入る。「過去の日記から作る」で Gemini が日記を読んで、人の名前・呼び名・地名・店などを読みつきで足す。
import React, { useState } from "react";
import { buildWordBook, wordOf } from "../../domain/aiDiary";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useDiary } from "../hibi/useDiary";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { inputStyle, secondaryButtonStyle, chipStyle, LINE_2, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";

const WordBook: React.FC = () => {
  const { key } = useGeminiKey();
  const { words, family, save } = useGeminiWords();
  const diary = useDiary();
  const [draft, setDraft] = useState("");
  const [building, setBuilding] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = (w: string): void => {
    if (!w.trim()) return;
    void save([...words, w.trim()]);
  };

  const build = async (): Promise<void> => {
    if (!diary.loaded || diary.entries.length === 0) return;
    setError(null);
    setMsg(null);
    setBuilding("日記を読んでいます…");
    try {
      const found = await buildWordBook((parts, opts) => askGemini(key, parts, opts), diary.entries, (done, total) =>
        setBuilding(`日記を読んでいます…（${Math.min(done + 1, total)}/${total}）`),
      );
      // 今ある言葉・家族の名前と同じものは足さない
      const have = new Set([...words, ...family].map(wordOf));
      const fresh = found.filter((w) => !have.has(wordOf(w)));
      await save([...words, ...fresh]);
      setMsg(`${fresh.length}個足したよ。違うのは押せば消せる`);
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく作れなかった");
    } finally {
      setBuilding(null);
    }
  };

  return (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE_2}` }}>
      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: TEXT_SUB, marginBottom: 4 }}>単語帳 {words.length > 0 && <span style={{ fontWeight: 400, color: TEXT_MUTED }}>{words.length}個</span>}</div>
      <p style={{ fontSize: "0.76rem", color: TEXT_MUTED, margin: "0 0 8px", lineHeight: 1.6 }}>
        声で日記と日記に聞くで、名前や地名をこの書き方にする。押すと消える。
      </p>
      <button type="button" onClick={() => void build()} disabled={building !== null || !diary.loaded} style={{ ...secondaryButtonStyle, width: "100%", marginBottom: 8, fontSize: "0.82rem", color: ACCENT, borderColor: ACCENT }}>
        {building ?? (diary.loaded ? "過去の日記から作る" : "日記を読み込み中…")}
      </button>
      {msg && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "0 0 8px" }}>{msg}</p>}
      {error && <p style={{ fontSize: "0.78rem", color: DANGER_COLOR, margin: "0 0 8px" }}>{error}</p>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8, maxHeight: 240, overflowY: "auto" }}>
        {family.map((w) => (
          <span key={`f-${w}`} style={{ ...chipStyle(false), opacity: 0.75 }} title="家族の一覧から自動">
            {w}（家族）
          </span>
        ))}
        {words.map((w) => (
          <button key={w} type="button" onClick={() => void save(words.filter((x) => x !== w))} style={chipStyle(true)} aria-label={`${w}を消す`}>
            {w} ×
          </button>
        ))}
      </div>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          add(draft);
          setDraft("");
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="足す言葉（例：花子（はなこ））" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
        <button type="submit" disabled={!draft.trim()} style={{ ...secondaryButtonStyle, padding: "8px 12px", fontSize: "0.82rem" }}>
          足す
        </button>
      </form>
    </div>
  );
};

export default WordBook;
