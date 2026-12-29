// src/components/growth/Words.tsx — 作品へのひとこと（だれが・いつ・何と書いたか）と、書く欄。MYME と家族用のアプリで同じ
import React, { useState } from "react";
import { toDateString } from "../../utils/dateUtils";
import { dayText } from "./growthParts";
import { LINE_2, LIT_TEXT, SURFACE_2, TEXT_MUTED, TEXT_SUB, inputStyle, lit } from "../uiStyles";

export interface Word {
  id: string;
  name: string;
  text: string;
  createdAt: number;
  /** 消せる（自分が書いた） */
  mine: boolean;
}

/** 名前の入った丸 */
export const NameDot: React.FC<{ name: string; size?: string }> = ({ name, size = "2.4rem" }) => {
  const short = Array.from(name.trim()).slice(0, 3).join("") || "？";
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: 999, background: SURFACE_2, color: TEXT_SUB, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: short.length > 2 ? "0.62rem" : "0.76rem", fontWeight: 600, flexShrink: 0, whiteSpace: "nowrap" }}>
      {short}
    </span>
  );
};

export const WordList: React.FC<{ words: Word[]; onDelete: (w: Word) => void }> = ({ words, onDelete }) => {
  const [open, setOpen] = useState<string | null>(null);
  if (words.length === 0) return null;
  return (
    <ul aria-label="ひとこと" style={{ listStyle: "none", margin: "20px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
      {words.map((w) => (
        <li key={w.id} style={{ display: "flex", gap: 11 }}>
          <NameDot name={w.name} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: "0.96rem", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{w.text}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.74rem", color: TEXT_MUTED, minHeight: "1.8rem" }}>
              {w.name}・{dayText(toDateString(new Date(w.createdAt)))}
              {w.mine &&
                (open === w.id ? (
                  <button type="button" onClick={() => onDelete(w)} style={{ ...link, color: "#e5786d" }}>
                    本当に消す
                  </button>
                ) : (
                  <button type="button" onClick={() => setOpen(w.id)} style={link}>
                    消す
                  </button>
                ))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
};
const link: React.CSSProperties = { background: "none", border: "none", padding: "4px 6px", fontSize: "0.74rem", color: TEXT_MUTED };

/** 書けたら true を返す（だめなら、打った文を残しておく） */
export const WordInput: React.FC<{ onAdd: (text: string) => Promise<boolean> }> = ({ onAdd }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (): Promise<void> => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const ok = await onAdd(t);
    setBusy(false);
    if (ok) setText("");
  };
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
      <textarea
        aria-label="ひとことを書く"
        placeholder="ひとことを書く"
        rows={text.includes("\n") || text.length > 18 ? 3 : 1}
        maxLength={500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ ...inputStyle, flex: 1, minWidth: 0, borderRadius: 24, padding: "11px 18px", border: `1px solid ${LINE_2}`, background: "#161412", lineHeight: 1.5, resize: "none" }}
      />
      {text.trim() && (
        <button type="button" onClick={() => void send()} disabled={busy} style={{ ...lit, color: LIT_TEXT, border: "none", borderRadius: 999, padding: "12px 18px", fontWeight: 600, fontSize: "0.9rem", flexShrink: 0 }}>
          {busy ? "…" : "送る"}
        </button>
      )}
    </div>
  );
};
