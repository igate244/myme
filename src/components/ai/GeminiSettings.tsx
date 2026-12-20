// src/components/ai/GeminiSettings.tsx — 設定の「Gemini（AI）」：APIキーを貼る欄（2026-12-20）
import React, { useState } from "react";
import { useGeminiKey } from "./useGeminiKey";
import WordBook from "./WordBook";
import StyleBook from "./StyleBook";
import DiaryIndexRow from "./DiaryIndexRow";
import { cardStyle, inputStyle, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, OK_COLOR } from "../uiStyles";

const GeminiSettings: React.FC = () => {
  const { key, loaded, save } = useGeminiKey();
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const store = async (value: string): Promise<void> => {
    try {
      await save(value);
      setDraft("");
      setMsg(value ? "保存した" : "消した");
    } catch (e) {
      console.error(e);
      setMsg("保存できなかった");
    }
  };

  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16 }}>
      <div style={{ color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem", marginBottom: 6 }}>Gemini（AI）</div>
      <p style={{ fontSize: "0.82rem", color: TEXT_SUB, margin: "0 0 10px", lineHeight: 1.7 }}>
        声で日記・日記に聞く・日記から「やること」候補に使う。Google AI Studio で作った APIキーを貼ってね。キーは自分のクラウドにだけ置く。
      </p>
      {loaded && key && (
        <p style={{ fontSize: "0.8rem", color: OK_COLOR, margin: "0 0 10px" }}>
          設定済み（…{key.slice(-4)}）
        </p>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="password"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={key ? "新しいキーに替えるときだけ" : "APIキーを貼る"}
          style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }}
        />
        <button type="button" disabled={!draft.trim()} onClick={() => void store(draft)} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px" }}>
          保存
        </button>
      </div>
      {key && (
        <button type="button" onClick={() => window.confirm("Geminiのキーを消す？") && void store("")} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 8, fontSize: "0.78rem", color: TEXT_MUTED }}>
          キーを消す
        </button>
      )}
      {msg && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "8px 0 0" }}>{msg}</p>}
      {key && <WordBook />}
      {key && <StyleBook />}
      {key && <DiaryIndexRow />}
    </div>
  );
};

export default GeminiSettings;
