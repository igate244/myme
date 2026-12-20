// src/components/ai/WordBook.tsx — 単語帳：声で日記と日記に聞くで、名前や地名を正しい書き方にするための言葉（2026-12-20）
// 設定には入口（WordBookRow）だけ置き、押すと1ページで開く。表（書き方｜よみ）で、足す・消す・過去の日記から作る。
// 家族の名前は家族の一覧から自動で入る（消せない）。保存は settings/geminiWords に「書き方（よみ）」の文字で。
import React, { useMemo, useState } from "react";
import { buildWordBook, wordOf } from "../../domain/aiDiary";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { useDiary } from "../hibi/useDiary";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { BG_COLOR, inputStyle, secondaryButtonStyle, primaryButtonStyle, LINE, LINE_2, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";

const readingOf = (s: string): string => s.match(/（(.*?)）$/)?.[1] ?? "";

/** 設定に置く入口 */
export const WordBookRow: React.FC = () => {
  const { words, family } = useGeminiWords();
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ display: "flex", alignItems: "center", width: "100%", marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE_2}`, background: "transparent", borderLeft: "none", borderRight: "none", borderBottom: "none", color: TEXT_MAIN, textAlign: "left", padding: "12px 0 0" }}
      >
        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: TEXT_SUB }}>単語帳</span>
        <span style={{ fontSize: "0.78rem", color: TEXT_MUTED, marginLeft: 8 }}>{words.length + family.length}個</span>
        <span style={{ marginLeft: "auto", color: TEXT_MUTED }}>›</span>
      </button>
      {open && <WordBookPage onClose={() => setOpen(false)} />}
    </>
  );
};

const cell: React.CSSProperties = { padding: "8px 6px", borderBottom: `1px solid ${LINE}`, fontSize: "0.88rem", verticalAlign: "middle", overflowWrap: "anywhere" };

const WordBookPage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { key } = useGeminiKey();
  const { words, family, save } = useGeminiWords();
  const diary = useDiary();
  const [word, setWord] = useState("");
  const [reading, setReading] = useState("");
  const [filter, setFilter] = useState("");
  const keyboardBox = useKeyboardViewport();
  const [building, setBuilding] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 家族の名前は自動で入る。よみを足すと、同じ書き方の言葉として単語帳に保存して、そちらを出す
  const rows = useMemo(() => {
    const f = filter.trim();
    const saved = new Set(words.map(wordOf));
    const fam = new Set(family);
    const list = [
      ...family.filter((w) => !saved.has(w)).map((w) => ({ raw: w, family: true, auto: true })),
      ...words.map((w) => ({ raw: w, family: fam.has(wordOf(w)), auto: false })),
    ];
    return f ? list.filter((r) => r.raw.includes(f)) : list;
  }, [family, words, filter]);

  const [editing, setEditing] = useState<{ raw: string; word: string; reading: string } | null>(null);
  const saveEdit = (): void => {
    if (!editing) return;
    const w = editing.word.trim();
    if (!w) return;
    const r = editing.reading.trim();
    const entry = r && r !== w ? `${w}（${r}）` : w;
    void save([...words.filter((x) => x !== editing.raw && wordOf(x) !== w), entry]);
    setEditing(null);
  };

  const add = (): void => {
    const w = word.trim();
    if (!w) return;
    const r = reading.trim();
    const entry = r && r !== w ? `${w}（${r}）` : w;
    void save([...words.filter((x) => wordOf(x) !== w), entry]);
    setWord("");
    setReading("");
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
      const have = new Set([...words, ...family].map(wordOf));
      const fresh = found.filter((w) => !have.has(wordOf(w)));
      await save([...words, ...fresh]);
      setMsg(`${fresh.length}個足したよ。違うのは消してね`);
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく作れなかった");
    } finally {
      setBuilding(null);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column", ...keyboardBox }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "calc(10px + env(safe-area-inset-top)) 12px 10px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", padding: "8px 6px" }}>
          ‹ 設定
        </button>
        <span style={{ flex: 1, textAlign: "center", fontWeight: 700, color: TEXT_MAIN }}>単語帳</span>
        <span style={{ width: 56, textAlign: "right", fontSize: "0.75rem", color: TEXT_MUTED }}>{words.length + family.length}個</span>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px 32px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10 }}>
        <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED, lineHeight: 1.6 }}>声で日記と日記に聞くで、名前や地名をこの書き方にする。行を押すと直せる。家族の名前は家族の一覧から自動で入る（よみは足せる）。</p>
        <button type="button" onClick={() => void build()} disabled={building !== null || !diary.loaded} style={{ ...secondaryButtonStyle, width: "100%", fontSize: "0.82rem", color: ACCENT, borderColor: ACCENT }}>
          {building ?? (diary.loaded ? "過去の日記から足す" : "日記を読み込み中…")}
        </button>
        {msg && <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{msg}</p>}
        {error && <p style={{ margin: 0, fontSize: "0.78rem", color: DANGER_COLOR }}>{error}</p>}

        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            add();
          }}
          style={{ display: "flex", gap: 6 }}
        >
          <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="書き方" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
          <input value={reading} onChange={(e) => setReading(e.target.value)} placeholder="よみ" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
          <button type="submit" disabled={!word.trim()} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 12px", fontSize: "0.82rem" }}>
            足す
          </button>
        </form>

        {words.length + family.length > 10 && (
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="しぼりこむ" type="search" style={{ ...inputStyle, fontSize: "0.85rem" }} />
        )}

        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr style={{ color: TEXT_MUTED, fontSize: "0.72rem", textAlign: "left" }}>
              <th style={{ ...cell, fontWeight: 600, fontSize: "0.72rem", width: "45%" }}>書き方</th>
              <th style={{ ...cell, fontWeight: 600, fontSize: "0.72rem" }}>よみ</th>
              <th style={{ ...cell, width: 48 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) =>
              editing && editing.raw === r.raw ? (
                <tr key={`e:${r.raw}`}>
                  <td style={cell}>
                    <input value={editing.word} onChange={(e) => setEditing({ ...editing, word: e.target.value })} disabled={r.family} style={{ ...inputStyle, padding: "5px 8px", fontSize: "0.85rem" }} />
                  </td>
                  <td style={cell}>
                    <input
                      value={editing.reading}
                      onChange={(e) => setEditing({ ...editing, reading: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                      autoFocus
                      placeholder="よみ"
                      style={{ ...inputStyle, padding: "5px 8px", fontSize: "0.85rem" }}
                    />
                  </td>
                  <td style={{ ...cell, textAlign: "right", whiteSpace: "nowrap" }}>
                    <button type="button" onClick={saveEdit} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.8rem", padding: "2px 4px" }}>
                      保存
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={(r.auto ? "f:" : "") + r.raw} onClick={() => setEditing({ raw: r.raw, word: wordOf(r.raw), reading: readingOf(r.raw) })} style={{ cursor: "pointer" }}>
                  <td style={{ ...cell, color: TEXT_MAIN }}>{wordOf(r.raw)}</td>
                  <td style={{ ...cell, color: TEXT_SUB }}>{readingOf(r.raw) || <span style={{ color: TEXT_MUTED }}>—</span>}</td>
                  <td style={{ ...cell, textAlign: "right" }}>
                    {r.auto ? (
                      <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>家族</span>
                    ) : (
                      <button
                        type="button"
                        aria-label={r.family ? `${wordOf(r.raw)}のよみを消す` : `${wordOf(r.raw)}を消す`}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          void save(words.filter((x) => x !== r.raw));
                        }}
                        style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.95rem", padding: "2px 6px" }}
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        {rows.length === 0 && <p style={{ margin: 0, fontSize: "0.8rem", color: TEXT_MUTED, textAlign: "center" }}>{filter ? "見つからない" : "まだ言葉がないよ"}</p>}
      </div>
    </div>
  );
};

export default WordBookRow;
