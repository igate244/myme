// src/components/korekara/Lifeline.tsx — 家族の「流れる年表」（2026-12-20、同日に横→縦へ）
//
// 1年＝1段で縦に流れる。段には家族の年齢（色の点＋歳）、入学などの節目、その年に置いたやりたいこと・手紙を短く。
// 年を押すとその年の中身（名前・学年・やりたいことのカード・「＋この年にやりたい」）が開く。
// 年表（過去・写真ぎっしり）と見分けがつくよう、こちらは余白多めで明るめ。先の年ほど淡くなる。
import React, { useState } from "react";
import { isOverdue, type FutureEntry } from "../../domain/future";
import type { LifeColumn } from "../../domain/lifeline";
import type { FamilyPerson } from "../kiroku/useFamily";
import { TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR, LINE } from "../uiStyles";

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
        gap: 8,
        alignItems: "flex-start",
        width: "100%",
        textAlign: "left",
        background: "rgba(236,230,218,0.07)",
        border: `1px solid ${late ? DANGER_COLOR + "88" : "rgba(226,195,155,0.25)"}`,
        borderRadius: 10,
        padding: "8px 10px",
        color: TEXT_MAIN,
        fontSize: "0.86rem",
        lineHeight: 1.5,
      }}
    >
      <span style={{ color: e.kind === "letter" ? TEXT_SUB : ACCENT, flexShrink: 0 }}>{e.kind === "letter" ? "✉" : "✦"}</span>
      <span style={{ minWidth: 0, ...wrap }}>
        {e.title}
        {late && <span style={{ display: "block", fontSize: "0.7rem", color: DANGER_COLOR }}>期限すぎ</span>}
        {!late && e.note && <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>{e.note}</span>}
      </span>
    </button>
  );
};

/** 名前の頭文字（「自分」は「自」） */
const initial = (name: string): string => Array.from(name.trim())[0] ?? "・";

const Lifeline: React.FC<{
  columns: LifeColumn[];
  people: FamilyPerson[];
  thisYear: number;
  today: string;
  onOpen: (e: FutureEntry) => (() => void) | undefined;
  onAdd: (year: number | null) => void;
}> = ({ columns, people, thisYear, today, onOpen, onAdd }) => {
  const [open, setOpen] = useState<string | null>(null);
  const colorOf = (id: string): string => people.find((p) => p.id === id)?.color ?? TEXT_SUB;
  const shownPeople = columns[0]?.rows.map((r) => r.person) ?? [];

  /** 年齢の1行（閉じても開いても同じ）：色の点＋頭文字＋歳＋学年 */
  const agesLine = (col: LifeColumn): React.ReactNode =>
    col.rows.length > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", fontSize: "0.8rem", color: TEXT_SUB, fontVariantNumeric: "tabular-nums" }}>
        {col.rows.map((r) => (
          <span key={r.person.id} style={{ display: "inline-flex", alignItems: "baseline", gap: 3 }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: colorOf(r.person.id), alignSelf: "center" }} />
            <span style={{ color: colorOf(r.person.id), fontSize: "0.72rem", fontWeight: 700 }}>{initial(r.person.name)}</span>
            <span style={{ color: r.age === null ? TEXT_MUTED : TEXT_MAIN }}>{r.age === null ? "－" : r.age}</span>
            {r.grade && <span style={{ fontSize: "0.66rem", color: TEXT_MUTED }}>{r.grade}</span>}
          </span>
        ))}
      </div>
    );

  return (
    <div>
      {shownPeople.length > 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", fontSize: "0.72rem", color: TEXT_MUTED, margin: "0 0 10px 64px" }}>
          {shownPeople.map((p) => (
            <span key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: colorOf(p.id) }} />
              {p.name}
            </span>
          ))}
        </div>
      )}

      <div style={{ position: "relative" }}>
        {/* 縦の線 */}
        <div style={{ position: "absolute", left: 56, top: 6, bottom: 6, width: 1, background: "rgba(226,195,155,0.25)" }} />
        {columns.map((col, idx) => {
          const someday = col.year === null;
          const isOpen = open === col.key;
          const fade = Math.max(0.025, 0.12 - idx * 0.005);
          const milestones = col.rows.flatMap((r) => r.milestones.map((m) => ({ ...m, person: r.person })));
          return (
            <section key={col.key} style={{ display: "flex", gap: 14, alignItems: "stretch", marginBottom: 6 }}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : col.key)}
                style={{ width: 50, flexShrink: 0, alignSelf: "flex-start", background: "transparent", border: "none", padding: "9px 0 0", textAlign: "right", color: TEXT_MAIN, lineHeight: 1 }}
              >
                <span style={{ display: "block", fontSize: someday ? "0.95rem" : "1.1rem", fontWeight: 300, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>
                  {someday ? "いつか" : col.year}
                </span>
                {!someday && <span style={{ display: "block", fontSize: "0.64rem", color: idx === 0 ? ACCENT : TEXT_MUTED, marginTop: 2 }}>{yearNote(col.year!, thisYear)}</span>}
              </button>

              <div
                role="button"
                tabIndex={0}
                onClick={() => setOpen(isOpen ? null : col.key)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  position: "relative",
                  borderRadius: 14,
                  padding: "10px 12px",
                  background: someday ? "transparent" : `linear-gradient(90deg, rgba(226,195,155,${fade}) 0%, rgba(226,195,155,0.015) 100%)`,
                  border: someday ? `1px dashed ${LINE}` : `1px solid rgba(226,195,155,${isOpen ? 0.4 : fade + 0.04})`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                {/* 線の上の点 */}
                <span
                  style={{
                    position: "absolute",
                    left: -11,
                    top: 16,
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: milestones.length || col.items.length ? ACCENT : "rgba(226,195,155,0.35)",
                  }}
                />
                {!isOpen ? (
                  <>
                    {agesLine(col)}
                    {milestones.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {milestones.map((m) => (
                          <span
                            key={`${m.person.id}-${m.label}`}
                            style={{
                              fontSize: "0.74rem",
                              color: TEXT_MAIN,
                              background: `${colorOf(m.person.id)}2e`,
                              border: `1px solid ${colorOf(m.person.id)}66`,
                              borderRadius: 999,
                              padding: "1px 8px",
                            }}
                          >
                            {MILESTONE_ICON(m.label)} {m.person.name} {m.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {col.items.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        {col.items.map((e) => (
                          <span key={e.id} style={{ fontSize: "0.82rem", color: isOverdue(e, today) ? DANGER_COLOR : TEXT_MAIN, ...wrap }}>
                            <span style={{ color: e.kind === "letter" ? TEXT_SUB : ACCENT }}>{e.kind === "letter" ? "✉ " : "✦ "}</span>
                            {e.title}
                          </span>
                        ))}
                      </div>
                    )}
                    {someday && col.items.length === 0 && <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>日付を決めていないやりたいこと</span>}
                  </>
                ) : (
                  <div onClick={(ev) => ev.stopPropagation()} style={{ display: "flex", flexDirection: "column", gap: 10, cursor: "default" }}>
                    {agesLine(col)}
                    {milestones.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {milestones.map((m) => (
                          <span
                            key={`${m.person.id}-${m.label}`}
                            style={{
                              fontSize: "0.92rem",
                              fontWeight: 700,
                              color: TEXT_MAIN,
                              background: `${colorOf(m.person.id)}24`,
                              borderLeft: `3px solid ${colorOf(m.person.id)}`,
                              borderRadius: 8,
                              padding: "6px 10px",
                            }}
                          >
                            {MILESTONE_ICON(m.label)} {m.person.name}の{m.label}
                            <span style={{ fontWeight: 400, fontSize: "0.74rem", color: TEXT_MUTED, marginLeft: 6 }}>{Number(m.date.slice(5, 7))}月</span>
                          </span>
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
                      style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "2px 0", textAlign: "left" }}
                    >
                      ＋ {someday ? "いつかやりたい" : `${col.year}年にやりたい`}
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default Lifeline;
