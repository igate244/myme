// src/components/korekara/Lifeline.tsx — 家族の「流れる年表」（2026-12-20、同日に横→縦、夜に見やすく直し）
//
// 左に時間の線（今年に光る点）、年ごとに大きく軽い数字・家族の年齢・節目・その年に置いたやりたいこと。予定のない年はまとめて1行。
// 色は控えめに、余白と文字の大小で見せる（2026-12-22 本人「カラフルすぎ・ごちゃごちゃ」「余白と色で美しくシンプルに」）。
// やりたいことの印で状態が分かる：✧ まだ／✦ やっている／✓ できた。押すと切りかわる。足すのは年ごとの控えめな＋。
import React from "react";
import { isOverdue, type FutureEntry } from "../../domain/future";
import type { LifeColumn } from "../../domain/lifeline";
import type { BucketItem } from "../../domain/models";
import type { FamilyPerson } from "../kiroku/useFamily";
import { TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR, OK_COLOR } from "../uiStyles";

const SAGE = "#9cb8a4";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

/** 節目の印（線画の旗）。色はその人の色 */
export const MilestoneIcon: React.FC<{ color: string; size?: number }> = ({ color, size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, verticalAlign: "-2px" }}>
    <path d="M5 21V4" />
    <path d="M5 4h11l-2 4 2 4H5" />
  </svg>
);

/** 節目まで「あと○年○か月」（月単位。過ぎていれば空） */
export const leftYM = (date: string, today: string): string => {
  const months = (Number(date.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + (Number(date.slice(5, 7)) - Number(today.slice(5, 7)));
  if (date < today && months <= 0) return "";
  // 今年中のものは「あと○日」（2026-12-22 本人の指定）
  if (date.slice(0, 4) === today.slice(0, 4) || months <= 1) {
    const days = Math.round((new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000);
    return days <= 0 ? (days === 0 ? "今日" : "") : `あと${days}日`;
  }
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `あと${y > 0 ? `${y}年` : ""}${m > 0 ? `${m}か月` : ""}`;
};

const yearNote = (year: number, thisYear: number): string => {
  const d = year - thisYear;
  if (d === 0) return "今年";
  if (d === 1) return "来年";
  return `${d}年後`;
};

const statusOf = (e: FutureEntry): BucketItem["status"] | null => (e.kind === "bucket" ? ((e.item as BucketItem | undefined)?.status ?? "want") : null);
const MARK: Record<BucketItem["status"], string> = { want: "✧", doing: "✦", done: "✓" };
const markColor = (e: FutureEntry): string => {
  const s = statusOf(e);
  return s === null ? TEXT_SUB : s === "done" ? OK_COLOR : s === "doing" ? ACCENT : TEXT_SUB;
};

export const lifelineId = (key: string): string => `lifeline-${key}`;

const Lifeline: React.FC<{
  columns: LifeColumn[];
  people: FamilyPerson[];
  thisYear: number;
  today: string;
  onOpen: (e: FutureEntry) => (() => void) | undefined;
  onStatus: (e: FutureEntry) => void;
  onAdd: (year: number | null) => void;
}> = ({ columns, people, thisYear, today, onOpen, onStatus, onAdd }) => {
  // 予定のない年が続くところは1行にまとめる
  type Block = { kind: "year"; col: LifeColumn; idx: number } | { kind: "gap"; from: number; to: number; key: string };
  const blocks: Block[] = [];
  columns.forEach((col, idx) => {
    const has = col.items.length > 0 || col.rows.some((r) => r.milestones.length > 0);
    if (has || idx === 0 || col.year === null) {
      blocks.push({ kind: "year", col, idx });
      return;
    }
    const last = blocks[blocks.length - 1];
    if (last && last.kind === "gap" && last.to === col.year! - 1) last.to = col.year!;
    else blocks.push({ kind: "gap", from: col.year!, to: col.year!, key: `gap-${col.year}` });
  });
  const LINE_X = 7;
  const ageText = (col: LifeColumn): string =>
    col.rows.map((r) => `${Array.from(r.person.name).slice(0, 2).join("")} ${r.age === null ? "－" : r.age}${r.grade ? `・${r.grade}` : ""}`).join("   ");
  const chip = (text: string, near: boolean): React.ReactNode =>
    text && (
      <span
        style={{
          flexShrink: 0,
          fontSize: "0.66rem",
          padding: "2px 8px",
          borderRadius: 999,
          whiteSpace: "nowrap",
          color: near ? "#1a160f" : TEXT_MUTED,
          background: near ? ACCENT : "rgba(236,230,218,0.06)",
          fontWeight: near ? 700 : 500,
        }}
      >
        {text}
      </span>
    );
  const isNear = (date: string): boolean => {
    const d = (new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000;
    return d >= 0 && d <= 30;
  };
  return (
    <div style={{ position: "relative", paddingLeft: 26 }}>
      {/* 時間の線：今年から先へ、だんだん淡く */}
      <div style={{ position: "absolute", left: LINE_X, top: 14, bottom: 0, width: 1.5, background: "linear-gradient(180deg, rgba(226,195,155,0.55) 0%, rgba(226,195,155,0.18) 40%, rgba(226,195,155,0.04) 100%)" }} />
      {blocks.map((b) => {
        if (b.kind === "gap")
          return (
            <div key={b.key} style={{ position: "relative", padding: "6px 0 14px" }}>
              <span style={{ position: "absolute", left: LINE_X - 26 - 1.5, top: 12, width: 4, height: 4, borderRadius: 999, background: "rgba(226,195,155,0.25)" }} />
              <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, letterSpacing: "0.04em", fontVariantNumeric: "tabular-nums" }}>
                {b.from === b.to ? b.from : `${b.from} – ${b.to}`}
              </span>
            </div>
          );
        const { col, idx } = b;
        const someday = col.year === null;
        const now = idx === 0;
        const milestones = col.rows.flatMap((r) => r.milestones.map((m) => ({ ...m, person: people.find((p) => p.id === r.person.id) ?? (r.person as FamilyPerson) })));
        return (
          <section id={lifelineId(col.key)} key={col.key} style={{ position: "relative", paddingBottom: 26, scrollMarginTop: 160 }}>
            {/* 線の上の点。今年は光る */}
            <span
              style={{
                position: "absolute",
                left: LINE_X - 26 - (now ? 4 : 3),
                top: now ? 10 : 11,
                width: now ? 10 : 7,
                height: now ? 10 : 7,
                borderRadius: 999,
                background: now ? ACCENT : "#14130f",
                border: now ? "none" : "1.5px solid rgba(226,195,155,0.55)",
                boxShadow: now ? "0 0 0 4px rgba(226,195,155,0.15), 0 0 14px rgba(226,195,155,0.55)" : "none",
              }}
            />
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span style={{ fontSize: someday ? "1.15rem" : "1.6rem", fontWeight: 200, letterSpacing: "0.02em", color: TEXT_MAIN, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>{someday ? "いつか" : col.year}</span>
              {!someday && <span style={{ fontSize: "0.72rem", color: now ? ACCENT : TEXT_MUTED, fontWeight: now ? 600 : 400 }}>{yearNote(col.year!, thisYear)}</span>}
              {/* 年ごとの控えめな＋（その年の終わりを期限に入れて足す。2026-12-23 本人「目立たないプラスはあっていい」） */}
              <button
                type="button"
                aria-label={someday ? "いつかやりたいことを足す" : `${col.year}年にやりたいことを足す`}
                onClick={() => onAdd(col.year)}
                style={{ marginLeft: "auto", background: "transparent", border: "none", color: TEXT_MUTED, opacity: 0.55, fontSize: "0.95rem", lineHeight: 1, padding: "2px 2px 2px 10px" }}
              >
                ＋
              </button>
            </div>
            {col.rows.length > 0 && (
              <div style={{ marginTop: 4, fontSize: "0.64rem", color: TEXT_MUTED, opacity: 0.8, letterSpacing: "0.02em", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ageText(col)}</div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {milestones.map((m) => (
                <div key={`${m.person.id}-${m.label}`} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 12px", borderRadius: 14, background: "rgba(156,184,164,0.08)" }}>
                  <MilestoneIcon color={SAGE} size={14} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: "0.9rem", color: TEXT_MAIN, ...wrap }}>
                    {m.person.name}の{m.label}
                  </span>
                  {chip(leftYM(m.date, today) || `${Number(m.date.slice(5, 7))}月`, isNear(m.date))}
                </div>
              ))}
              {col.items.map((e) => {
                const st = statusOf(e);
                const late = st !== "done" && isOverdue(e, today);
                const doing = st === "doing";
                return (
                  <div
                    key={e.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 12px 4px 4px",
                      borderRadius: 14,
                      background: doing ? "rgba(226,195,155,0.10)" : "rgba(236,230,218,0.04)",
                      border: `1px solid ${doing ? "rgba(226,195,155,0.35)" : "transparent"}`,
                    }}
                  >
                    {st !== null ? (
                      <button
                        type="button"
                        onClick={() => onStatus(e)}
                        aria-label={`状態を切りかえる（今：${st === "done" ? "達成" : doing ? "やっている" : "まだ"}）`}
                        style={{ width: 32, height: 36, flexShrink: 0, background: "transparent", border: "none", padding: 0, color: markColor(e), fontSize: "0.95rem" }}
                      >
                        {MARK[st]}
                      </button>
                    ) : (
                      <span style={{ width: 32, flexShrink: 0, textAlign: "center", color: TEXT_MUTED }}>✉</span>
                    )}
                    <button
                      type="button"
                      onClick={onOpen(e)}
                      style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: "7px 0", color: late ? DANGER_COLOR : TEXT_MAIN, fontSize: "0.9rem", lineHeight: 1.45, ...wrap }}
                    >
                      {e.title}
                    </button>
                    {late ? chip("期限すぎ", false) : e.date ? chip(leftYM(e.date, today), isNear(e.date)) : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default Lifeline;
