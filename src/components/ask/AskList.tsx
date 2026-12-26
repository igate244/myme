// src/components/ask/AskList.tsx — 前の質問の一覧（新しい順、月ごと）。言葉で探せて、押すとその会話を続きから
import React, { useMemo, useState } from "react";
import { flat } from "../../domain/askRecords";
import { wordsOf } from "../../domain/search";
import type { Talk } from "../../domain/selfAsk";
import { ACCENT, inputStyle, LINE, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const oneLine: React.CSSProperties = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const plain = (s: string): string =>
  s
    .replace(/[#*`>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const TalkRow: React.FC<{ talk: Talk; month?: boolean; onOpen: () => void }> = ({ talk, month, onOpen }) => {
  const first = talk.turns[0];
  const day = Number(first.at.slice(8)) || "";
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 58, padding: "9px 2px", border: "none", borderTop: `1px solid ${LINE}`, background: "transparent", textAlign: "left", color: TEXT_MAIN }}
    >
      <span style={{ width: month ? "3.3em" : "1.9em", flexShrink: 0, whiteSpace: "nowrap", fontSize: month ? "0.86rem" : "1.15rem", fontWeight: 800, color: ACCENT, fontVariantNumeric: "tabular-nums" }}>{month && day ? `${Number(first.at.slice(5, 7))}/${day}` : day}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ ...oneLine, fontSize: "0.92rem", fontWeight: 600 }}>{first.q}</span>
        <span style={{ ...oneLine, fontSize: "0.76rem", color: TEXT_SUB }}>{plain(first.answer).slice(0, 60)}</span>
      </span>
      <span style={{ flexShrink: 0, fontSize: "0.74rem", color: TEXT_MUTED, textAlign: "right" }}>
        {talk.turns.some((t) => t.mode === "deep") && <span style={{ display: "block", color: ACCENT }}>熟考</span>}
        {talk.turns.length > 1 && `${talk.turns.length}問`}
      </span>
    </button>
  );
};

/** talks は古い順 */
const AskList: React.FC<{ talks: Talk[]; loading: boolean; onOpen: (id: string) => void }> = ({ talks, loading, onOpen }) => {
  const [q, setQ] = useState("");
  const months = useMemo(() => {
    const words = wordsOf(q).map(flat);
    const hit = talks.filter((t) => {
      const text = flat(t.turns.map((x) => `${x.q}${x.about ?? ""}${x.answer}`).join(""));
      return words.every((w) => text.includes(w));
    });
    const by = new Map<string, Talk[]>();
    for (const t of [...hit].sort((a, b) => b.turns[0].createdAt.localeCompare(a.turns[0].createdAt))) by.set(t.turns[0].at.slice(0, 7), [...(by.get(t.turns[0].at.slice(0, 7)) ?? []), t]);
    return [...by];
  }, [talks, q]);
  const shown = months.reduce((n, [, l]) => n + l.length, 0);
  if (talks.length === 0) return <p style={{ margin: "18px 0", fontSize: "0.86rem", color: TEXT_MUTED }}>{loading ? "読み込み中…" : "まだ何も聞いていない。聞いたことは、ここに全部残る。"}</p>;
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" placeholder="言葉でさがす" aria-label="前の質問をさがす" style={{ ...inputStyle, background: SURFACE_2, border: "none" }} />
      <p style={{ margin: "8px 2px 0", fontSize: "0.74rem", color: TEXT_MUTED }}>{q.trim() ? (shown ? `${shown}件` : "見つからなかった") : `全部で${talks.length}件`}</p>
      {months.map(([m, list]) => (
        <section key={m} aria-label={m}>
          <h2 style={{ margin: "16px 2px 6px", fontSize: "0.82rem", fontWeight: 600, color: TEXT_SUB }}>{m ? `${Number(m.slice(0, 4))}年${Number(m.slice(5))}月` : "日付なし"}</h2>
          {list.map((t) => (
            <TalkRow key={t.id} talk={t} onOpen={() => onOpen(t.id)} />
          ))}
        </section>
      ))}
    </>
  );
};

export default AskList;
