// src/components/ai/WordBook.tsx — 単語帳：声で日記と日記に聞くで、名前や地名を正しい書き方にするための言葉（2026-12-20）
// 設定には入口（WordBookRow）だけ置き、押すと1ページで開く。表（書き方｜よみ）で、足す・消す・過去の日記から作る。
// 家族の名前は家族の一覧から自動で入る（消せない）。保存は settings/geminiWords に「書き方（よみ）：意味」の文字で（読み・意味はなくてもいい）。
// 意味は声で日記のときに聞き分けの手がかりとして Gemini に渡す。「意味をAIで埋める」で空のところだけ日記から推測して入れる（2026-12-21）。
import React, { useEffect, useMemo, useState } from "react";
import { buildWordBook, formatWord, guessWordMeanings, parseWord, wordOf } from "../../domain/aiDiary";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { useDiary } from "../hibi/useDiary";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { BG_COLOR, inputStyle, secondaryButtonStyle, primaryButtonStyle, LINE, LINE_2, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";

const readingOf = (s: string): string => parseWord(s).reading;
const meaningOf = (s: string): string => parseWord(s).meaning;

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
  const [meaning, setMeaning] = useState("");
  const store = useLifeStore();
  const [familyNote, setFamilyNote] = useState("");
  useEffect(() => {
    // 家族の続柄を意味の推測の手がかりにする（名前はその場で読むだけ。どこにも書かない）
    store
      .getFamilyMembers()
      .then((m) => setFamilyNote(m.map((x) => `${x.name}（${x.role === "partner" ? "配偶者" : x.role === "other" ? "家族" : "子ども"}${x.birthDate ? `・${x.birthDate.slice(0, 4)}年生まれ` : ""}）`).join("、")))
      .catch(() => {});
  }, [store]);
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

  const [editing, setEditing] = useState<{ raw: string; word: string; reading: string; meaning: string } | null>(null);
  const saveEdit = (): void => {
    if (!editing) return;
    const w = editing.word.trim();
    if (!w) return;
    const entry = formatWord({ word: w, reading: editing.reading.trim(), meaning: editing.meaning });
    void save([...words.filter((x) => x !== editing.raw && wordOf(x) !== w), entry]);
    setEditing(null);
  };

  const add = (): void => {
    const w = word.trim();
    if (!w) return;
    const entry = formatWord({ word: w, reading: reading.trim(), meaning });
    void save([...words.filter((x) => wordOf(x) !== w), entry]);
    setWord("");
    setReading("");
    setMeaning("");
  };

  // 意味が空の言葉だけ、日記での使われ方から推測して入れる（入っている意味は変えない。違えば本人が直す）
  const emptyMeaning = [...family.filter((f) => !words.some((x) => wordOf(x) === f)), ...words].filter((x) => !meaningOf(x)).length;
  const fillMeanings = async (): Promise<void> => {
    if (!diary.loaded) return;
    setError(null);
    setMsg(null);
    setBuilding("意味を考えています…");
    try {
      const savedByWord = new Map(words.map((x) => [wordOf(x), x]));
      const all = [...family.filter((f) => !savedByWord.has(f)), ...words];
      const targets = all.filter((x) => !meaningOf(x));
      const guessed = await guessWordMeanings((parts, opts) => askGemini(key, parts, opts), targets, diary.entries, familyNote, (done, total) =>
        setBuilding(`意味を考えています…（${Math.min(done, total)}/${total}）`),
      );
      let n = 0;
      const next = [...words];
      for (const x of targets) {
        const p = parseWord(x);
        const m = guessed[p.word];
        if (!m) continue;
        const entry = formatWord({ word: p.word, reading: p.reading, meaning: m });
        const i = next.indexOf(x);
        if (i >= 0) next[i] = entry;
        else next.push(entry); // 家族の名前（自動）は、意味つきで単語帳に保存する
        n++;
      }
      await save(next);
      setMsg(n > 0 ? `${n}個に意味を入れたよ。違うのは押して直してね` : "日記から意味がわかる言葉がなかった");
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく考えられなかった");
    } finally {
      setBuilding(null);
    }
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
        <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED, lineHeight: 1.6 }}>声で日記と日記に聞くで、名前や地名をこの書き方にする。意味（誰・何か）があると聞き分けやすくなる。行を押すと直せる。家族の名前は家族の一覧から自動で入る（よみ・意味は足せる）。</p>
        <button type="button" onClick={() => void build()} disabled={building !== null || !diary.loaded} style={{ ...secondaryButtonStyle, width: "100%", fontSize: "0.82rem", color: ACCENT, borderColor: ACCENT }}>
          {building ?? (diary.loaded ? "過去の日記から足す" : "日記を読み込み中…")}
        </button>
        <button
          type="button"
          onClick={() => void fillMeanings()}
          disabled={building !== null || !diary.loaded || emptyMeaning === 0 || !key}
          style={{ ...secondaryButtonStyle, width: "100%", fontSize: "0.82rem", opacity: emptyMeaning === 0 ? 0.5 : 1 }}
        >
          {emptyMeaning === 0 ? "意味は全部入っている" : `意味をAIで埋める（空の${emptyMeaning}個・数円以内）`}
        </button>
        {msg && <p style={{ margin: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{msg}</p>}
        {error && <p style={{ margin: 0, fontSize: "0.78rem", color: DANGER_COLOR }}>{error}</p>}

        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            add();
          }}
          style={{ display: "flex", flexDirection: "column", gap: 6 }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="書き方" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
            <input value={reading} onChange={(e) => setReading(e.target.value)} placeholder="よみ" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input value={meaning} onChange={(e) => setMeaning(e.target.value)} placeholder="意味（例：妻の名前・近所のスーパー）" style={{ ...inputStyle, flex: 1, minWidth: 0, fontSize: "0.85rem" }} />
            <button type="submit" disabled={!word.trim()} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px", fontSize: "0.82rem" }}>
              足す
            </button>
          </div>
        </form>

        {words.length + family.length > 10 && (
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="しぼりこむ" type="search" style={{ ...inputStyle, fontSize: "0.85rem" }} />
        )}

        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr style={{ color: TEXT_MUTED, fontSize: "0.72rem", textAlign: "left" }}>
              <th style={{ ...cell, fontWeight: 600, fontSize: "0.72rem", width: "28%" }}>書き方</th>
              <th style={{ ...cell, fontWeight: 600, fontSize: "0.72rem", width: "26%" }}>よみ</th>
              <th style={{ ...cell, fontWeight: 600, fontSize: "0.72rem" }}>意味</th>
              <th style={{ ...cell, width: 36 }} />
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
                  <td style={cell}>
                    <input
                      value={editing.meaning}
                      onChange={(e) => setEditing({ ...editing, meaning: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                      placeholder="意味"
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
                <tr key={(r.auto ? "f:" : "") + r.raw} onClick={() => setEditing({ raw: r.raw, word: wordOf(r.raw), reading: readingOf(r.raw), meaning: meaningOf(r.raw) })} style={{ cursor: "pointer" }}>
                  <td style={{ ...cell, color: TEXT_MAIN }}>{wordOf(r.raw)}</td>
                  <td style={{ ...cell, color: TEXT_SUB }}>{readingOf(r.raw) || <span style={{ color: TEXT_MUTED }}>—</span>}</td>
                  <td style={{ ...cell, color: TEXT_SUB, fontSize: "0.8rem", overflowWrap: "anywhere" }}>{meaningOf(r.raw) || <span style={{ color: TEXT_MUTED }}>—</span>}</td>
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
