// src/components/home/BirthdayCard.tsx — ホームの誕生日。近い順に3人を横に並べて「あと何日」（2026-12-27、本人「知り合いの誕生日が良いな」）
//
// 家族と、人間図鑑から自動で取り込んだ人（linked/LinkedAutoImport）を一緒に、近い順に並べる（domain/birthdays.ts）。先のことでも必ず出すので、1人でも誕生日が分かれば空かない。
// 押すとその人のページ。家族の誕生日が1週間以内なら「＋準備」（ToDoの欄で書き始める）。連絡してとは言わない。
import React, { useMemo } from "react";
import { nextBirthdays, type BirthdayRow } from "../../domain/birthdays";
import type { OpenFn } from "../../navigation";
import { driveLinkQ, todosQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useFamily } from "../kiroku/useFamily";
import { openPerson, usePeople } from "../people/usePeople";
import { ACCENT, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard, Icon } from "./parts";

const SHOWN = 3;
/** この日数より近くなったら目立たせる */
const NEAR = 7;
const WEEK = "日月火水木金土";
const dayText = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}（${WEEK[new Date(`${date}T00:00:00`).getDay()]}）`;
const Cake: React.FC = () => (
  <Icon color={ACCENT} size={17}>
    <path d="M4 20.5h16M5.5 20.5V14a2 2 0 012-2h9a2 2 0 012 2v6.5M5.5 16.3c1.1 0 1.1 1 2.2 1s1.1-1 2.2-1 1.1 1 2.1 1 1.1-1 2.2-1 1.1 1 2.2 1 1-1 2.1-1M12 12V8.5M12 5.8a.9.9 0 100-1.8.9.9 0 000 1.8z" />
  </Icon>
);

const BirthdayCard: React.FC<{ today: string; onOpen: OpenFn; onPrepare: (title: string, due: string) => void }> = ({ today, onOpen, onPrepare }) => {
  const family = useFamily();
  const { book, loaded } = usePeople();
  const link = useLive(driveLinkQ.zukan);
  const todos = useLive(todosQ);
  const rows = useMemo(
    () =>
      nextBirthdays(
        family.people.filter((p) => p.id !== "self"),
        book.people,
        today,
      ),
    [family.people, book, today],
  );
  const card: React.CSSProperties = { ...homeCard, padding: "10px 0 4px", overflow: "hidden" };
  if (!family.loaded || !loaded || link.loading) return <section aria-hidden="true" style={{ ...card, minHeight: 108 }} />;

  const todayCount = rows.filter((r) => r.daysLeft === 0).length;
  const shown = rows.slice(0, Math.max(SHOWN, todayCount));
  const connected = Boolean(link.data); // 端末のファイルから入れただけだと、自動では新しくならない
  const prepare = (r: BirthdayRow): React.ReactNode => {
    const title = `${r.name}の誕生日の準備`;
    if (!r.family || r.daysLeft < 1 || r.daysLeft > 7 || (todos.data ?? []).some((t) => t.title === title && t.due === r.date)) return null;
    return (
      <button
        key={r.id}
        type="button"
        aria-label={`${r.name}の誕生日の準備を足す`}
        onClick={() => onPrepare(title, r.date)}
        style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", background: "transparent", border: "none", color: ACCENT, fontSize: "0.78rem", padding: "10px 0 10px 12px", margin: "-8px 0", whiteSpace: "nowrap" }}
      >
        ＋{r.name}の準備
      </button>
    );
  };
  /** 1人分。図鑑の人は押すとその人のページ。家族だけの人は押せない */
  const person = (r: BirthdayRow, i: number): React.ReactNode => {
    const style: React.CSSProperties = { display: "block", width: "100%", minHeight: 62, boxSizing: "border-box", textAlign: "left", background: "transparent", border: "none", padding: "2px 0 8px", color: TEXT_MAIN };
    const strong = i === 0 || r.daysLeft <= 7;
    const inner = (
      <>
        <span style={{ display: "block", color: strong ? ACCENT : TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: "0.74rem", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis" }}>
          {r.daysLeft <= 1 ? (
            <strong style={{ fontSize: "1.3rem", lineHeight: 1.25 }}>{r.daysLeft === 0 ? "今日" : "明日"}</strong>
          ) : (
            <>
              あと<strong style={{ fontSize: "1.45rem", lineHeight: 1.15, margin: "0 2px", letterSpacing: "-0.02em" }}>{r.daysLeft}</strong>日
            </>
          )}
          {i === 0 && r.tag && <span style={{ marginLeft: 6, color: TEXT_MUTED }}>{r.tag}</span>}
        </span>
        <strong style={{ display: "block", fontSize: "0.9rem", lineHeight: 1.35, overflowWrap: "anywhere" }}>{r.name}</strong>
        <span style={{ display: "block", marginTop: 1, fontSize: "0.72rem", lineHeight: 1.4, color: TEXT_MUTED }}>{dayText(r.date)}{r.turns ? <> <span style={{ whiteSpace: "nowrap" }}>{r.turns}歳</span></> : null}</span>
      </>
    );
    return (
      <div key={r.id} style={{ minWidth: 0, display: "flex", flexDirection: "column", padding: "0 6px 0 11px", borderLeft: i % columns === 0 ? "none" : `1px solid ${LINE}` }}>
        {r.personId ? (
          <button type="button" onClick={() => openPerson({ kind: "person", id: r.personId! })} style={style}>
            {inner}
          </button>
        ) : (
          <div style={style}>{inner}</div>
        )}
      </div>
    );
  };
  const columns = Math.min(3, shown.length);
  const guide = (text: string, onClick: () => void, top: boolean): React.ReactNode => (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        textAlign: "left",
        background: "transparent",
        border: "none",
        borderTop: top ? `1px solid ${LINE}` : "none",
        padding: "11px 16px",
        color: TEXT_SUB,
        fontSize: "0.8rem",
        lineHeight: 1.5,
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
      <Chevron />
    </button>
  );
  if (connected && shown.length > 0) {
    // ふだんは1行。1週間以内の人がいる間だけ、面を付けて目立たせる
    const near = shown[0].daysLeft <= NEAR;
    const left = (r: BirthdayRow): string => (r.daysLeft === 0 ? "今日" : r.daysLeft === 1 ? "明日" : `あと${r.daysLeft}日`);
    const one = (r: BirthdayRow): React.ReactNode => {
      const hot = r.daysLeft <= NEAR;
      const inner = (
        <>
          <strong style={{ fontWeight: hot ? 700 : 500, color: hot ? TEXT_MAIN : TEXT_SUB }}>{r.name}</strong>
          <span style={{ marginLeft: 5, color: hot ? ACCENT : TEXT_MUTED, fontWeight: hot ? 700 : 400 }}>{left(r)}</span>
          {hot && <span style={{ marginLeft: 6, color: TEXT_MUTED, fontSize: "0.74rem" }}>{dayText(r.date)}{r.turns ? ` ${r.turns}歳` : ""}</span>}
        </>
      );
      const style: React.CSSProperties = { background: "transparent", border: "none", height: "2.5rem", padding: 0, display: "flex", alignItems: "center", color: TEXT_SUB, fontSize: hot ? "0.88rem" : "0.8rem", whiteSpace: "nowrap", flexShrink: 0, maxWidth: "100%", overflow: "hidden" };
      return r.personId ? (
        <button key={r.id} type="button" onClick={() => openPerson({ kind: "person", id: r.personId! })} style={style}>
          {inner}
        </button>
      ) : (
        <span key={r.id} style={style}>
          {inner}
        </span>
      );
    };
    const hot = shown.filter((r) => r.daysLeft <= NEAR);
    const rest = shown.filter((r) => r.daysLeft > NEAR);
    return (
      <section aria-label="誕生日" style={near ? { ...homeCard, padding: "3px 16px" } : { padding: "0 16px" }}>
        {hot.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
            <Cake />
            {one(r)}
            <span style={{ flex: 1 }} />
            {prepare(r)}
          </div>
        ))}
        {rest.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 9, paddingLeft: near ? 26 : 0, marginTop: near ? -6 : 0 }}>
            {!near && <Cake />}
            {/* 1行に入りきらない人は、途中で切らずに隠す（2段目に回ったものは見えない） */}
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexWrap: "wrap", columnGap: 14, height: "2.5rem", overflow: "hidden" }}>{rest.map(one)}</div>
          </div>
        )}
      </section>
    );
  }
  return (
    <section aria-label="誕生日" style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "0 16px" }}>
        <Cake />
        <strong style={{ flex: 1, whiteSpace: "nowrap", fontSize: "0.92rem" }}>誕生日</strong>
        {shown.map(prepare)}
      </div>
      {shown.length > 0 && <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, rowGap: 4, padding: "4px 6px 0 5px" }}>{shown.map(person)}</div>}
      {!connected
        ? guide(book.people.length > 0 ? "設定で人間図鑑とつなぐと、誕生日が自動で新しくなる" : shown.length > 0 ? "設定で人間図鑑とつなぐと、知り合いの誕生日も出る" : "設定で人間図鑑とつなぐと、知り合いの誕生日が近い順に出る", () => onOpen("settings"), shown.length > 0)
        : shown.length === 0 && guide("人間図鑑に誕生日を入れると、近い順にここに出る", () => openPerson({ kind: "list" }), false)}
    </section>
  );
};

export default BirthdayCard;
