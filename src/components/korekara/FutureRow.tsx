// src/components/korekara/FutureRow.tsx — 未来の年表の1行（年表のホームと「これから」で共通）
import React from "react";
import { isOverdue, type FutureEntry } from "../../domain/future";
import type { FamilyPerson } from "../kiroku/useFamily";
import { SURFACE, LINE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, SECTION_COLORS, DANGER_COLOR } from "../uiStyles";

const KIND_LABEL: Record<FutureEntry["kind"], string> = {
  bucket: "やりたいこと",
  letter: "手紙をひらく日",
  birthday: "誕生日",
  annual: "毎年の日",
  review: "見直し",
};

const daysBetween = (from: string, to: string): number =>
  Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);

/** 「今日」「あと5日」「あと3か月」「あと4年」 */
export const leftText = (date: string, today: string): string => {
  const d = daysBetween(today, date);
  if (d < 0) return `${-d}日過ぎた`;
  if (d === 0) return "今日";
  if (d < 45) return `あと${d}日`;
  if (d < 365 * 2) return `あと${Math.round(d / 30)}か月`;
  return `あと${Math.floor(d / 365)}年`;
};

const formatDate = (date: string, today: string): string => {
  const [y, m, d] = date.split("-").map(Number);
  return y === Number(today.slice(0, 4)) ? `${m}月${d}日` : `${y}年${m}月${d}日`;
};

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

const FutureRow: React.FC<{
  entry: FutureEntry;
  people: FamilyPerson[];
  today: string;
  onOpen?: () => void;
  last?: boolean;
}> = ({ entry: e, people, today, onOpen, last }) => {
  const person = (id: string) => people.find((p) => p.id === id);
  const color =
    e.kind === "bucket"
      ? SECTION_COLORS.bucketList
      : e.kind === "letter"
        ? SECTION_COLORS.legacy
        : e.kind === "review"
          ? SECTION_COLORS.profile
          : person(e.people[0])?.color ?? TEXT_MUTED;
  const overdue = isOverdue(e, today);
  const quiet = e.kind === "birthday" || e.kind === "annual" || e.kind === "review";
  return (
    <div style={{ display: "flex", gap: 12 }}>
      <div style={{ width: 14, display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
        <span style={{ width: 11, height: 11, borderRadius: 999, marginTop: 6, border: `2px solid ${color}`, background: quiet ? "transparent" : color, boxSizing: "border-box" }} />
        {!last && <span style={{ flex: 1, width: 1, background: LINE, marginTop: 2 }} />}
      </div>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        style={{
          flex: 1,
          minWidth: 0,
          textAlign: "left",
          background: quiet ? "transparent" : SURFACE,
          border: quiet ? "none" : `1px solid ${LINE}`,
          borderRadius: 12,
          padding: quiet ? "2px 0 14px" : "10px 12px",
          marginBottom: quiet ? 0 : 12,
          color: "inherit",
          opacity: 1,
          display: "flex",
          flexDirection: "column",
          gap: 3,
        }}
      >
        <span style={{ fontSize: "0.72rem", color: overdue ? DANGER_COLOR : TEXT_MUTED, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {e.date ? (
            <>
              <span style={{ color: overdue ? DANGER_COLOR : color, fontWeight: 700 }}>{formatDate(e.date, today)}</span>
              <span>{leftText(e.date, today)}</span>
            </>
          ) : (
            <span style={{ color, fontWeight: 700 }}>いつか</span>
          )}
          <span>・{KIND_LABEL[e.kind]}</span>
        </span>
        <span style={{ fontSize: quiet ? "0.9rem" : "0.95rem", fontWeight: quiet ? 600 : 700, color: quiet ? TEXT_SUB : TEXT_MAIN, lineHeight: 1.5, ...wrap }}>
          {e.kind === "letter" ? `✉ ${e.title}` : e.title}
          {e.note && <span style={{ fontSize: "0.78rem", color: TEXT_MUTED, fontWeight: 500 }}>　{e.note}</span>}
        </span>
        {!quiet && e.people.length > 0 && (
          <span style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
            {e.people.map((id) => {
              const p = person(id);
              return (
                <span key={id} style={{ fontSize: "0.68rem", color: p?.color ?? TEXT_MUTED, border: `1px solid ${(p?.color ?? TEXT_MUTED)}55`, borderRadius: 999, padding: "0 8px" }}>
                  {p?.name ?? "（一覧にない人）"}
                </span>
              );
            })}
          </span>
        )}
      </button>
    </div>
  );
};

export default FutureRow;
