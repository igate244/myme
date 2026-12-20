// src/components/korekara/Lifeline.tsx — 家族の「流れる年表」（2026-12-20）
//
// 1年＝1列で横に流れる。列ごとに家族の年齢・学年、入学などの節目、その年に置いたやりたいこと・手紙。
// 年表（過去・写真ぎっしり）と見分けがつくよう、こちらは余白多めで明るめ。先の年ほど背景が淡くなる。
import React, { useEffect, useRef } from "react";
import { isOverdue, type FutureEntry } from "../../domain/future";
import type { LifeColumn } from "../../domain/lifeline";
import type { FamilyPerson } from "../kiroku/useFamily";
import { TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR, LINE } from "../uiStyles";

const COL_W = 164;
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const MILESTONE_ICON = (label: string): string =>
  label.includes("小学校") ? "🎒" : label.includes("中学") ? "🏫" : label.includes("高校入学") ? "🎓" : label.includes("卒業") ? "🌸" : label.includes("成人") ? "🎉" : "✨";

const yearNote = (year: number, thisYear: number): string => {
  const d = year - thisYear;
  if (d === 0) return "今年";
  if (d === 1) return "来年";
  return `${d}年後`;
};

const Item: React.FC<{ e: FutureEntry; today: string; onOpen?: () => void }> = ({ e, today, onOpen }) => {
  const late = isOverdue(e, today);
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        display: "flex",
        gap: 6,
        alignItems: "flex-start",
        width: "100%",
        textAlign: "left",
        background: "rgba(236,230,218,0.07)",
        border: `1px solid ${late ? DANGER_COLOR + "88" : "rgba(226,195,155,0.25)"}`,
        borderRadius: 10,
        padding: "7px 9px",
        color: TEXT_MAIN,
        fontSize: "0.8rem",
        lineHeight: 1.5,
      }}
    >
      <span style={{ color: e.kind === "letter" ? TEXT_SUB : ACCENT, flexShrink: 0 }}>{e.kind === "letter" ? "✉" : "✦"}</span>
      <span style={{ minWidth: 0, ...wrap }}>
        {e.title}
        {late && <span style={{ display: "block", fontSize: "0.68rem", color: DANGER_COLOR }}>期限すぎ</span>}
        {!late && e.note && <span style={{ display: "block", fontSize: "0.68rem", color: TEXT_MUTED }}>{e.note}</span>}
      </span>
    </button>
  );
};

const Lifeline: React.FC<{
  columns: LifeColumn[];
  people: FamilyPerson[];
  thisYear: number;
  today: string;
  onOpen: (e: FutureEntry) => (() => void) | undefined;
  onAdd: (year: number | null) => void;
}> = ({ columns, people, thisYear, today, onOpen, onAdd }) => {
  const ref = useRef<HTMLDivElement>(null);
  const colorOf = (id: string): string => people.find((p) => p.id === id)?.color ?? TEXT_SUB;

  // 縦スクロールの中で横にスワイプしやすいよう、始めは今年の列から
  useEffect(() => {
    ref.current?.scrollTo({ left: 0 });
  }, []);

  return (
    <div
      ref={ref}
      style={{
        display: "flex",
        gap: 10,
        overflowX: "auto",
        scrollSnapType: "x mandatory",
        WebkitOverflowScrolling: "touch",
        padding: "4px 2px 14px",
        margin: "0 -2px",
      }}
    >
      {columns.map((col, idx) => {
        const fade = Math.max(0.03, 0.13 - idx * 0.006);
        const someday = col.year === null;
        return (
          <section
            key={col.key}
            style={{
              flex: `0 0 ${COL_W}px`,
              scrollSnapAlign: "start",
              borderRadius: 16,
              padding: "14px 12px 12px",
              background: someday ? "transparent" : `linear-gradient(180deg, rgba(226,195,155,${fade}) 0%, rgba(226,195,155,0.02) 100%)`,
              border: someday ? `1px dashed ${LINE}` : `1px solid rgba(226,195,155,${fade + 0.05})`,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              minHeight: 260,
            }}
          >
            <div>
              <div style={{ fontSize: someday ? "1.2rem" : "1.55rem", fontWeight: 300, color: TEXT_MAIN, letterSpacing: "0.02em", lineHeight: 1.1 }}>
                {someday ? "いつか" : col.year}
              </div>
              <div style={{ fontSize: "0.7rem", color: idx === 0 ? ACCENT : TEXT_MUTED, marginTop: 2 }}>
                {someday ? "日付を決めていない" : yearNote(col.year!, thisYear)}
              </div>
            </div>

            {col.rows.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {col.rows.map((r) => (
                  <div key={r.person.id}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.76rem", color: r.age === null ? TEXT_MUTED : TEXT_SUB }}>
                      <span style={{ width: 7, height: 7, borderRadius: 999, background: colorOf(r.person.id), flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.person.name}</span>
                      <span style={{ color: TEXT_MAIN, fontVariantNumeric: "tabular-nums" }}>{r.age === null ? "－" : `${r.age}歳`}</span>
                    </div>
                    {r.grade && <div style={{ fontSize: "0.66rem", color: TEXT_MUTED, paddingLeft: 13 }}>{r.grade}</div>}
                    {r.milestones.map((m) => (
                      <div
                        key={m.label}
                        style={{
                          marginTop: 3,
                          marginLeft: 13,
                          fontSize: "0.72rem",
                          color: TEXT_MAIN,
                          background: `${colorOf(r.person.id)}2e`,
                          border: `1px solid ${colorOf(r.person.id)}66`,
                          borderRadius: 999,
                          padding: "1px 8px",
                          display: "inline-block",
                        }}
                      >
                        {MILESTONE_ICON(m.label)} {m.label}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {col.items.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {col.items.map((e) => (
                  <Item key={e.id} e={e} today={today} onOpen={onOpen(e)} />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onAdd(col.year)}
              style={{ marginTop: "auto", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.74rem", padding: "4px 0", textAlign: "left" }}
            >
              ＋ {someday ? "いつかやりたい" : "この年にやりたい"}
            </button>
          </section>
        );
      })}
    </div>
  );
};

export default Lifeline;
