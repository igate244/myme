// src/components/home/BirthdayCard.tsx — ホームの誕生日。いちばん近い人を大きく「あと何日」、そのあとの人を2人（2026-12-27、本人「知り合いの誕生日が良いな」）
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
const WEEK = "日月火水木金土";
const dayText = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}（${WEEK[new Date(`${date}T00:00:00`).getDay()]}）`;
const leftText = (r: BirthdayRow): string => (r.daysLeft === 0 ? "今日" : r.daysLeft === 1 ? "明日" : `あと${r.daysLeft}日`);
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
  const card: React.CSSProperties = { ...homeCard, padding: "12px 0 6px", overflow: "hidden" };
  if (!family.loaded || !loaded || link.loading) return <section aria-hidden="true" style={{ ...card, minHeight: 128 }} />;

  const todayCount = rows.filter((r) => r.daysLeft === 0).length;
  const [first, ...rest] = rows.slice(0, Math.max(SHOWN, todayCount));
  const connected = Boolean(link.data); // 端末のファイルから入れただけだと、自動では新しくならない
  const open = (r: BirthdayRow): (() => void) | undefined => (r.personId ? () => openPerson({ kind: "person", id: r.personId! }) : undefined);
  const plain: React.CSSProperties = { flex: 1, minWidth: 0, display: "flex", alignItems: "center", textAlign: "left", background: "transparent", border: "none", padding: 0, color: TEXT_MAIN };
  /** 図鑑の人は押すとその人のページ。家族だけの人は押せない */
  const line = (r: BirthdayRow, style: React.CSSProperties, children: React.ReactNode): React.ReactNode => {
    const go = open(r);
    return go ? (
      <button type="button" onClick={go} style={{ ...plain, ...style }}>
        {children}
      </button>
    ) : (
      <div style={{ ...plain, ...style }}>{children}</div>
    );
  };
  const prepare = (r: BirthdayRow): React.ReactNode => {
    const title = `${r.name}の誕生日の準備`;
    if (!r.family || r.daysLeft < 1 || r.daysLeft > 7 || (todos.data ?? []).some((t) => t.title === title && t.due === r.date)) return null;
    return (
      <button
        type="button"
        aria-label={`${r.name}の誕生日の準備を足す`}
        onClick={() => onPrepare(title, r.date)}
        style={{ flexShrink: 0, background: "transparent", border: "none", color: ACCENT, fontSize: "0.76rem", padding: "13px 4px", whiteSpace: "nowrap" }}
      >
        ＋準備
      </button>
    );
  };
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
  return (
    <section aria-label="誕生日" style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "0 16px" }}>
        <Cake />
        <strong style={{ fontSize: "0.92rem" }}>誕生日</strong>
      </div>
      {first && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 16px 10px" }}>
          {line(
            first,
            { gap: 16, minHeight: 58 },
            <>
              <span style={{ flexShrink: 0, minWidth: 74, color: ACCENT, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                {first.daysLeft <= 1 ? (
                  <strong style={{ fontSize: "1.8rem", lineHeight: 1.2 }}>{leftText(first)}</strong>
                ) : (
                  <>
                    <span style={{ fontSize: "0.78rem" }}>あと</span>
                    <strong style={{ fontSize: "2.2rem", lineHeight: 1.1, margin: "0 2px", letterSpacing: "-0.02em" }}>{first.daysLeft}</strong>
                    <span style={{ fontSize: "0.78rem" }}>日</span>
                  </>
                )}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: "1.08rem", lineHeight: 1.35, overflowWrap: "anywhere" }}>{first.name}</strong>
                <span style={{ display: "block", marginTop: 3, fontSize: "0.78rem", lineHeight: 1.45, color: TEXT_SUB }}>{[dayText(first.date), first.turns && `${first.turns}歳になる`, first.tag].filter(Boolean).join("・")}</span>
              </span>
            </>,
          )}
          {prepare(first)}
        </div>
      )}
      {rest.map((r) => (
        <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 16px", borderTop: `1px solid ${LINE}` }}>
          {line(
            r,
            { gap: 8, minHeight: 44 },
            <>
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.9rem", lineHeight: 1.4, overflowWrap: "anywhere" }}>
                {r.name}
                <span style={{ fontSize: "0.74rem", color: TEXT_MUTED, marginLeft: 8 }}>{[dayText(r.date), r.turns && `${r.turns}歳`].filter(Boolean).join("・")}</span>
              </span>
              <span style={{ flexShrink: 0, fontSize: "0.82rem", fontWeight: 700, color: r.daysLeft <= 7 ? ACCENT : TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{leftText(r)}</span>
            </>,
          )}
          {prepare(r)}
        </div>
      ))}
      {!connected
        ? guide(book.people.length > 0 ? "設定で人間図鑑とつなぐと、誕生日が自動で新しくなる" : first ? "設定で人間図鑑とつなぐと、知り合いの誕生日も出る" : "設定で人間図鑑とつなぐと、知り合いの誕生日が近い順に出る", () => onOpen("settings"), Boolean(first))
        : !first && guide("人間図鑑に誕生日を入れると、近い順にここに出る", () => openPerson({ kind: "list" }), false)}
    </section>
  );
};

export default BirthdayCard;
