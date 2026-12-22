// src/components/korekara/Lifeline.tsx — 家族の「流れる年表」（2026-12-20、同日に横→縦、夜に見やすく直し）
//
// 1年＝1段で縦に流れる。段には家族の年齢（色の点＋頭文字＋歳・学年）、節目、その年に置いたやりたいこと・手紙を短く。
// 年を押すとその年が開く（年齢は1行のまま、節目とやりたいことが主役）。追加は年ごとの「＋」に集約（右下の＋は置かない）。
// やりたいことの印で状態が分かる：✧ まだ／✦ やっている／✓ できた。開いた年で印を押すと切りかわる。
// 年表（過去・写真ぎっしり）と見分けがつくよう、こちらは余白多めで明るめ。先の年ほど淡くなる。
import React from "react";
import { isOverdue, type FutureEntry } from "../../domain/future";
import type { LifeColumn, Milestone } from "../../domain/lifeline";
import type { BucketItem } from "../../domain/models";
import type { FamilyPerson } from "../kiroku/useFamily";
import { TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR, LINE, OK_COLOR } from "../uiStyles";

/** 落ち着いた見た目（色の点なし・人の色を使わない・帯を薄く）。2026-12-22 本人の指定「カラフルすぎ・ごちゃごちゃ」。前の見た目に戻すときは false に */
export const CALM_VISION = true;
/** 見出し型（カード枠なし。年の見出しの右に年齢を1行、下に項目。2026-12-22 本人の選択）。前の左に年・右にカードの形に戻すときは false に */
export const LIST_VISION = true;
/** 時間の線つき（左に細い線、今年に光る点。大きく軽い年の数字、項目は柔らかいカード、予定のない年はまとめて1行）。
 *  2026-12-22 本人「文字だらけでなく余白と色で美しくシンプルに」。参考：Timepage（数字の大きさの強弱・色のカード）、
 *  Minimal Calendar（要らない要素を削る・文字の大小で順番をつける）、カウントダウン系（残りを小さな札で）。戻すときは false に */
export const FLOW_VISION = true;
const SAGE = "#9cb8a4";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

/** 名前の頭文字（「自分」は「自」） */
const initial = (name: string): string => Array.from(name.trim())[0] ?? "・";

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

const Item: React.FC<{ e: FutureEntry; today: string; onOpen?: () => void; onStatus?: () => void }> = ({ e, today, onOpen, onStatus }) => {
  const st = statusOf(e);
  const late = st !== "done" && isOverdue(e, today);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        background: "rgba(236,230,218,0.07)",
        border: `1px solid ${late ? DANGER_COLOR + "88" : st === "doing" ? ACCENT + "66" : "rgba(226,195,155,0.22)"}`,
        borderRadius: 10,
        opacity: st === "done" ? 0.65 : 1,
      }}
    >
      {st !== null ? (
        <button
          type="button"
          onClick={onStatus}
          aria-label={`状態を切りかえる（今：${st === "done" ? "達成" : st === "doing" ? "やっている" : "まだ"}）`}
          style={{ background: "transparent", border: "none", padding: "7px 4px 7px 10px", color: markColor(e), fontSize: "0.95rem", lineHeight: 1.4, width: 30, textAlign: "center" }}
        >
          {MARK[st]}
        </button>
      ) : (
        <span style={{ padding: "7px 4px 7px 10px", color: TEXT_SUB, width: 30, textAlign: "center", lineHeight: 1.5 }}>✉</span>
      )}
      <button
        type="button"
        onClick={onOpen}
        style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: "8px 10px 8px 4px", color: TEXT_MAIN, fontSize: "0.88rem", lineHeight: 1.5 }}
      >
        <span style={{ textDecoration: st === "done" ? "line-through" : "none", ...wrap }}>{e.title}</span>
        {late && <span style={{ display: "block", fontSize: "0.7rem", color: DANGER_COLOR }}>期限すぎ</span>}
        {!late && st === "doing" && <span style={{ display: "block", fontSize: "0.7rem", color: ACCENT }}>やっている</span>}
        {!late && st !== "doing" && e.note && <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>{e.note}</span>}
      </button>
    </div>
  );
};

export const lifelineId = (key: string): string => `lifeline-${key}`;

const Lifeline: React.FC<{
  columns: LifeColumn[];
  people: FamilyPerson[];
  thisYear: number;
  today: string;
  openKey: string | null;
  onOpenKey: (key: string | null) => void;
  onOpen: (e: FutureEntry) => (() => void) | undefined;
  onStatus: (e: FutureEntry) => void;
  onAdd: (year: number | null) => void;
}> = ({ columns, people, thisYear, today, openKey, onOpenKey, onOpen, onStatus, onAdd }) => {
  const personColor = (id: string): string => people.find((p) => p.id === id)?.color ?? TEXT_SUB;
  const colorOf = (id: string): string => (CALM_VISION ? TEXT_MUTED : personColor(id));

  /** 年齢の1行（閉じても開いても同じ）：色の点＋頭文字＋歳＋学年 */
  const agesLine = (col: LifeColumn): React.ReactNode =>
    col.rows.length > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: CALM_VISION ? "0 10px" : "2px 12px", fontSize: CALM_VISION ? "0.76rem" : "0.8rem", color: TEXT_SUB, fontVariantNumeric: "tabular-nums", paddingRight: 22 }}>
        {col.rows.map((r) => (
          <span key={r.person.id} style={{ display: "inline-flex", alignItems: "baseline", gap: 3 }}>
            {!CALM_VISION && <span style={{ width: 6, height: 6, borderRadius: 999, background: colorOf(r.person.id), alignSelf: "center" }} />}
            <span style={{ color: colorOf(r.person.id), fontSize: "0.72rem", fontWeight: CALM_VISION ? 500 : 700 }}>{initial(r.person.name)}</span>
            <span style={{ color: r.age === null ? TEXT_MUTED : TEXT_MAIN }}>{r.age === null ? "－" : r.age}</span>
            {r.grade && <span style={{ fontSize: "0.66rem", color: TEXT_MUTED }}>{r.grade}</span>}
          </span>
        ))}
      </div>
    );

  /** 節目の行：線画の旗＋その人の色の細い左線と薄い帯（やりたいこととは見た目を分ける） */
  const milestoneRow = (m: Milestone & { person: FamilyPerson }, big: boolean): React.ReactNode => (
    <span
      key={`${m.person.id}-${m.label}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: big ? "0.9rem" : "0.78rem",
        fontWeight: big ? 700 : 500,
        color: TEXT_MAIN,
        background: CALM_VISION ? "transparent" : `${colorOf(m.person.id)}1f`,
        borderLeft: `2px solid ${CALM_VISION ? "rgba(226,195,155,0.45)" : colorOf(m.person.id)}`,
        borderRadius: "0 8px 8px 0",
        padding: big ? "6px 10px" : "2px 8px",
      }}
    >
      <MilestoneIcon color={CALM_VISION ? ACCENT : colorOf(m.person.id)} size={big ? 14 : 12} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {m.person.name}の{m.label}
        {big && <span style={{ fontWeight: 400, fontSize: "0.74rem", color: TEXT_MUTED, marginLeft: 6 }}>{Number(m.date.slice(5, 7))}月</span>}
      </span>
      {leftYM(m.date, today) && <span style={{ fontWeight: 400, fontSize: "0.7rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{leftYM(m.date, today)}</span>}
    </span>
  );

  if (FLOW_VISION) {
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
  }

  if (LIST_VISION)
    return (
      <div>
        {columns.map((col, idx) => {
          const someday = col.year === null;
          const milestones = col.rows.flatMap((r) => r.milestones.map((m) => ({ ...m, person: people.find((p) => p.id === r.person.id) ?? (r.person as FamilyPerson) })));
          const empty = milestones.length === 0 && col.items.length === 0;
          return (
            <section id={lifelineId(col.key)} key={col.key} style={{ borderTop: `1px solid ${LINE}`, padding: empty ? "8px 0" : "10px 0 12px", scrollMarginTop: 160 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: "0.95rem", fontWeight: 600, color: empty ? TEXT_SUB : TEXT_MAIN, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{someday ? "いつか" : col.year}</span>
                {!someday && <span style={{ fontSize: "0.68rem", color: idx === 0 ? ACCENT : TEXT_MUTED, flexShrink: 0 }}>{yearNote(col.year!, thisYear)}</span>}
                <span style={{ flex: 1, minWidth: 0, fontSize: "0.66rem", color: TEXT_MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {col.rows
                    .map((r) => `${Array.from(r.person.name).slice(0, 2).join("")}${r.age === null ? "－" : r.age}${r.grade ? ` ${r.grade}` : ""}`)
                    .join("　")}
                </span>
                <button
                  type="button"
                  aria-label={someday ? "いつかやりたいことを足す" : `${col.year}年にやりたいことを足す`}
                  onClick={() => onAdd(col.year)}
                  style={{ flexShrink: 0, background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.9rem", padding: "0 2px 0 6px", lineHeight: 1 }}
                >
                  ＋
                </button>
              </div>
              {!empty && (
                <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6 }}>
                  {milestones.map((m) => (
                    <div key={`${m.person.id}-${m.label}`} style={{ display: "flex", alignItems: "center", gap: 8, padding: "3px 0", fontSize: "0.86rem", color: TEXT_MAIN }}>
                      <span style={{ width: 18, display: "flex", justifyContent: "center", flexShrink: 0 }}>
                        <MilestoneIcon color={TEXT_MUTED} size={12} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0, ...wrap }}>
                        {m.person.name}の{m.label}
                      </span>
                      <span style={{ fontSize: "0.7rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{leftYM(m.date, today) || `${Number(m.date.slice(5, 7))}月`}</span>
                    </div>
                  ))}
                  {col.items.map((e) => {
                    const st = statusOf(e);
                    const late = st !== "done" && isOverdue(e, today);
                    const open = onOpen(e);
                    return (
                      <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
                        {st !== null ? (
                          <button
                            type="button"
                            onClick={() => onStatus(e)}
                            aria-label={`状態を切りかえる（今：${st === "done" ? "達成" : st === "doing" ? "やっている" : "まだ"}）`}
                            style={{ width: 18, flexShrink: 0, background: "transparent", border: "none", padding: "3px 0", color: markColor(e), fontSize: "0.85rem", lineHeight: 1.4 }}
                          >
                            {MARK[st]}
                          </button>
                        ) : (
                          <span style={{ width: 18, flexShrink: 0, textAlign: "center", color: TEXT_MUTED, fontSize: "0.8rem" }}>✉</span>
                        )}
                        <button
                          type="button"
                          onClick={open}
                          style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: "3px 0", color: late ? DANGER_COLOR : TEXT_MAIN, fontSize: "0.86rem", lineHeight: 1.5, ...wrap }}
                        >
                          {e.title}
                          {st === "doing" && <span style={{ marginLeft: 6, fontSize: "0.68rem", color: ACCENT }}>やっている</span>}
                          {late && <span style={{ marginLeft: 6, fontSize: "0.68rem", color: DANGER_COLOR }}>期限すぎ</span>}
                        </button>
                        {e.date && !late && <span style={{ fontSize: "0.7rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{leftYM(e.date, today)}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );

  return (
    <div style={{ position: "relative" }}>
      {/* 縦の線 */}
      <div style={{ position: "absolute", left: CALM_VISION ? 70 : 56, top: 6, bottom: 6, width: 1, background: CALM_VISION ? "rgba(226,195,155,0.15)" : "rgba(226,195,155,0.25)" }} />
      {columns.map((col, idx) => {
        const someday = col.year === null;
        const isOpen = openKey === col.key;
        const fade = Math.max(0.025, 0.12 - idx * 0.005);
        const milestones = col.rows.flatMap((r) => r.milestones.map((m) => ({ ...m, person: people.find((p) => p.id === r.person.id) ?? (r.person as FamilyPerson) })));
        const toggle = (): void => onOpenKey(isOpen ? null : col.key);
        return (
          <section id={lifelineId(col.key)} key={col.key} style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: CALM_VISION ? 4 : 6, scrollMarginTop: 160 }}>
            <button
              type="button"
              onClick={toggle}
              style={{ width: CALM_VISION ? 64 : 50, flexShrink: 0, background: "transparent", border: "none", padding: "10px 0 0", textAlign: "right", color: TEXT_MAIN, lineHeight: 1 }}
            >
              <span style={{ display: "block", fontSize: someday ? "0.95rem" : CALM_VISION ? "0.95rem" : "1.1rem", fontWeight: 300, fontVariantNumeric: "tabular-nums", color: CALM_VISION ? TEXT_SUB : undefined }}>{someday ? "いつか" : col.year}</span>
              {!someday && <span style={{ display: "block", fontSize: "0.62rem", color: idx === 0 ? ACCENT : TEXT_MUTED, marginTop: 3 }}>{yearNote(col.year!, thisYear)}</span>}
              {/* 年齢は年の下に1人1行、小さく灰色で（2026-12-22 本人の選択。カードの中はやりたいことと節目だけ） */}
              {CALM_VISION && col.rows.length > 0 && (
                <span style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 6, fontSize: "0.62rem", color: TEXT_MUTED, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>
                  {col.rows.map((r) => (
                    <span key={r.person.id} style={{ whiteSpace: "nowrap" }}>
                      {Array.from(r.person.name).slice(0, 2).join("")} {r.age === null ? "－" : r.age}
                      {r.grade && <span style={{ marginLeft: 2 }}>{r.grade}</span>}
                    </span>
                  ))}
                </span>
              )}
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={toggle}
              style={{
                flex: 1,
                minWidth: 0,
                position: "relative",
                borderRadius: 14,
                padding: CALM_VISION ? "8px 12px" : "10px 12px",
                background: someday || CALM_VISION ? "transparent" : `linear-gradient(90deg, rgba(226,195,155,${fade}) 0%, rgba(226,195,155,0.015) 100%)`,
                border: someday ? `1px dashed ${LINE}` : CALM_VISION ? `1px solid ${isOpen ? "rgba(226,195,155,0.4)" : LINE}` : `1px solid rgba(226,195,155,${isOpen ? 0.4 : fade + 0.04})`,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                cursor: "pointer",
              }}
            >
              {/* 線の上の点（年の数字と同じ高さ） */}
              <span
                style={{
                  position: "absolute",
                  left: -11,
                  top: 14,
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: milestones.length || col.items.length ? (CALM_VISION ? "rgba(226,195,155,0.7)" : ACCENT) : "rgba(226,195,155,0.3)",
                }}
              />
              {/* その年に足す（閉じていても押せる） */}
              <button
                type="button"
                aria-label={someday ? "いつかやりたいことを足す" : `${col.year}年にやりたいことを足す`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onAdd(col.year);
                }}
                style={{ position: "absolute", right: 4, top: 4, width: 30, height: 30, background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "1rem", lineHeight: 1 }}
              >
                ＋
              </button>

              {!CALM_VISION && agesLine(col)}
              {CALM_VISION && !isOpen && milestones.length === 0 && col.items.length === 0 && <span style={{ minHeight: 14 }} />}

              {!isOpen ? (
                <>
                  {milestones.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingRight: 24 }}>{milestones.map((m) => milestoneRow(m, false))}</div>}
                  {col.items.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingRight: CALM_VISION || (someday && col.rows.length === 0) ? 24 : 0 }}>
                      {col.items.map((e) => {
                        const st = statusOf(e);
                        return (
                          <span
                            key={e.id}
                            style={{
                              fontSize: "0.82rem",
                              color: st !== "done" && isOverdue(e, today) ? DANGER_COLOR : st === "done" ? TEXT_MUTED : TEXT_MAIN,
                              textDecoration: st === "done" ? "line-through" : "none",
                              ...wrap,
                            }}
                          >
                            <span style={{ color: markColor(e), textDecoration: "none", display: "inline-block", width: 16 }}>{st ? MARK[st] : "✉"}</span>
                            {e.title}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {someday && col.items.length === 0 && <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>日付を決めていないやりたいこと</span>}
                </>
              ) : (
                <div onClick={(ev) => ev.stopPropagation()} style={{ display: "flex", flexDirection: "column", gap: 8, cursor: "default", marginTop: 2 }}>
                  {milestones.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{milestones.map((m) => milestoneRow(m, true))}</div>}
                  {col.items.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {col.items.map((e) => (
                        <Item key={e.id} e={e} today={today} onOpen={onOpen(e)} onStatus={() => onStatus(e)} />
                      ))}
                    </div>
                  )}
                  {milestones.length === 0 && col.items.length === 0 && (
                    <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{someday ? "日付を決めていないやりたいことはまだない" : "この年にはまだ何もない"}</span>
                  )}
                  <button type="button" onClick={() => onAdd(col.year)} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "2px 0", textAlign: "left" }}>
                    ＋ {someday ? "いつかやりたい" : `${col.year}年にやりたい`}
                  </button>
                  <span style={{ fontSize: "0.66rem", color: TEXT_MUTED }}>やりたいことの印を押すと ✧まだ → ✦やっている → ✓達成</span>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default Lifeline;
