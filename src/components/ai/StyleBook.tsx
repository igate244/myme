// src/components/ai/StyleBook.tsx — 文体：声で日記を自分の書き方に寄せるための「説明書＋見本」（2026-12-20）
// 「過去の日記から作る」で Gemini が日記40件ほどを読んで書き方の説明書を作り、見本には実際の日記を5件選ぶ。どちらも直せる。
import React, { useEffect, useState } from "react";
import { buildStyle } from "../../domain/aiDiary";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useDiary } from "../hibi/useDiary";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiStyle } from "./useGeminiStyle";
import { textareaStyle, secondaryButtonStyle, primaryButtonStyle, LINE, LINE_2, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";

const StyleBook: React.FC = () => {
  const { key } = useGeminiKey();
  const { style, save } = useGeminiStyle();
  const diary = useDiary();
  const [guide, setGuide] = useState(style?.guide ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => setGuide(style?.guide ?? ""), [style?.guide]);

  const build = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const s = await buildStyle((parts, opts) => askGemini(key, parts, opts), diary.entries);
      await save(s);
      setOpen(true);
      setMsg("作ったよ。違うところは直して保存してね");
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく作れなかった");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE_2}` }}>
      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: TEXT_SUB, marginBottom: 4 }}>文体 {style && <span style={{ fontWeight: 400, color: TEXT_MUTED }}>作成済み</span>}</div>
      <p style={{ fontSize: "0.76rem", color: TEXT_MUTED, margin: "0 0 8px", lineHeight: 1.6 }}>
        声で日記を自分の書き方に寄せる。書き方の説明書と、自分の日記の見本を毎回いっしょに送る。
      </p>
      <button type="button" onClick={() => void build()} disabled={busy || !diary.loaded} style={{ ...secondaryButtonStyle, width: "100%", fontSize: "0.82rem", color: ACCENT, borderColor: ACCENT }}>
        {busy ? "日記を読んでいます…" : !diary.loaded ? "日記を読み込み中…" : style ? "過去の日記から作り直す" : "過去の日記から作る"}
      </button>
      {msg && <p style={{ fontSize: "0.78rem", color: TEXT_MUTED, margin: "8px 0 0" }}>{msg}</p>}
      {error && <p style={{ fontSize: "0.78rem", color: DANGER_COLOR, margin: "8px 0 0" }}>{error}</p>}
      {style && (
        <button type="button" onClick={() => setOpen((v) => !v)} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 8, fontSize: "0.8rem" }}>
          {open ? "中身を閉じる" : "中身を見る・直す"}
        </button>
      )}
      {style && open && (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: "0.75rem", color: TEXT_MUTED }}>書き方の説明書</span>
          <textarea value={guide} onChange={(e) => setGuide(e.target.value)} rows={10} style={{ ...textareaStyle, fontSize: "0.82rem" }} />
          <button type="button" disabled={guide === style.guide} onClick={() => void save({ ...style, guide }).then(() => setMsg("説明書を保存した"))} style={{ ...primaryButtonStyle, padding: "8px 14px" }}>
            説明書を保存
          </button>
          <span style={{ fontSize: "0.75rem", color: TEXT_MUTED, marginTop: 6 }}>見本（自分の日記から{style.samples.length}件。合わないのは外せる）</span>
          {style.samples.map((s, i) => (
            <div key={i} style={{ border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 10px", fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.6, whiteSpace: "pre-wrap", position: "relative" }}>
              {s}
              <button type="button" onClick={() => void save({ ...style, samples: style.samples.filter((_, j) => j !== i) })} style={{ display: "block", marginTop: 6, background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.75rem", padding: 0 }}>
                この見本を外す
              </button>
            </div>
          ))}
          <button type="button" onClick={() => window.confirm("文体を消す？") && void save(null)} style={{ ...secondaryButtonStyle, fontSize: "0.78rem", color: TEXT_MUTED }}>
            文体を消す
          </button>
        </div>
      )}
    </div>
  );
};

export default StyleBook;
