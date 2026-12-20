// src/components/hibi/InputLine.tsx — その日のインプット（本・曲・映画・言葉）の1行（2026-12-20 夜）
// 読んだ・聴いた・観た日だけ書く。押すとその場で書ける。好きなもの一覧にあるものには ★ を付ける。
import React, { useEffect, useState } from "react";
import { matchCollection, splitInput } from "../../domain/dailyInput";
import type { CollectionItem } from "../../domain/selfQA";
import { cardLabelStyle, LINE, TEXT_MAIN, TEXT_MUTED, ACCENT } from "../uiStyles";

const InputLine: React.FC<{ value?: string; collection: CollectionItem[]; finished?: string; onSave: (text: string | null) => void }> = ({ value, collection, finished, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]);
  const liked = new Set(matchCollection(value ?? "", collection).map((c) => c.title.toLowerCase().replace(/\s+/g, "")));
  const isLiked = (part: string): boolean => {
    const p = part.toLowerCase().replace(/\s+/g, "");
    return [...liked].some((t) => p.includes(t) || t.includes(p));
  };
  const commit = (): void => {
    setEditing(false);
    if ((value ?? "") !== text.trim()) onSave(text.trim() || null);
  };

  return (
    <div style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: "6px 12px", marginTop: -10, marginBottom: 18 }}>
    {finished && (
      <div style={{ fontSize: "0.8rem", color: TEXT_MAIN, padding: "4px 0", borderBottom: `1px solid ${LINE}`, overflowWrap: "anywhere" }}>
        <span style={{ ...cardLabelStyle, marginBottom: 0, color: ACCENT, marginRight: 10 }}>読了</span>
        {finished}
        <span style={{ fontSize: "0.68rem", color: TEXT_MUTED, marginLeft: 6 }}>読書記録から</span>
      </div>
    )}
    <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 32 }}>
      <span style={{ ...cardLabelStyle, marginBottom: 0, color: ACCENT, flexShrink: 0 }}>インプット</span>
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commit();
          }}
          style={{ flex: 1, minWidth: 0 }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            autoFocus
            enterKeyHint="done"
            placeholder="本・曲・映画・言葉（、で区切る）"
            style={{ width: "100%", background: "transparent", border: "none", outline: "none", color: TEXT_MAIN, fontSize: "0.88rem", padding: "4px 0" }}
          />
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: "4px 0", fontSize: "0.88rem", color: value ? TEXT_MAIN : TEXT_MUTED, overflowWrap: "anywhere" }}
        >
          {value
            ? splitInput(value).map((p, i) => (
                <span key={p}>
                  {i > 0 && "、"}
                  {isLiked(p) && <span style={{ color: ACCENT }}>★</span>}
                  {p}
                </span>
              ))
            : "読んだ・聴いた・観たもの、心に残った言葉（あれば）"}
        </button>
      )}
    </div>
    </div>
  );
};

export default InputLine;
