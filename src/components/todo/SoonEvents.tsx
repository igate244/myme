// src/components/todo/SoonEvents.tsx — ToDo の一番上（ホームのToDoの欄と「ToDoの全部」）に、1週間以内に来る家族の誕生日と毎年の日を出す（2026-12-25、本人の選択）
//
// ToDo ではないので済みにはしない。日が過ぎれば消える。「準備を足す」で、その日を期限にした ToDo を書き始められる。
// ホームの欄の中（inCard）には毎年の日だけ出す。誕生日は下の BirthdayCard に出る（2026-12-27）。
// 自分の誕生日は出さない（前の日に「自分の説明書の見直し」のToDoが出る）。もとは年表の「家族と毎年の日」。
import React, { useMemo } from "react";
import type { TodoItem } from "../../domain/models";
import { upcomingEvents, type Upcoming } from "../../domain/timeline";
import { useFamily } from "../kiroku/useFamily";
import { ACCENT, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const WITHIN = 7;
const WEEK = "日月火水木金土";

const countText = (u: Upcoming): string => (!u.count ? "" : u.kind === "birthday" ? `${u.count}歳` : `${u.count}周年`);
const md = (date: string): string => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
const dayText = (date: string): string => `${md(date)}（${WEEK[new Date(`${date}T00:00:00`).getDay()]}）`;

const SoonEvents: React.FC<{ today: string; todos: TodoItem[]; onPrepare: (title: string, date: string) => void; inCard?: boolean }> = ({ today, todos, onPrepare, inCard }) => {
  const { people, events } = useFamily();
  const list = useMemo(() => upcomingEvents(inCard ? [] : people.filter((p) => p.id !== "self"), events, today, WITHIN), [people, events, today, inCard]);
  if (list.length === 0) return null;
  const left = (u: Upcoming): string => (u.daysLeft === 0 ? "今日" : u.daysLeft === 1 ? "明日" : `あと${u.daysLeft}日`);
  const prepare = (u: Upcoming): { title: string; show: boolean } => {
    const title = `${u.label}の準備`;
    return { title, show: u.daysLeft > 0 && !todos.some((t) => t.title === title && t.due === u.date) };
  };
  // ホームのToDoの欄の中：1件1行
  if (inCard)
    return (
      <section aria-label="もうすぐ来る日">
        {list.map((u) => {
          const p = prepare(u);
          return (
            <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 15px", borderBottom: `1px solid ${LINE_2}`, fontSize: "0.86rem" }}>
              <span style={{ flex: 1, minWidth: 0, color: TEXT_MAIN, overflowWrap: "anywhere", lineHeight: 1.45 }}>
                {u.label}
                <span style={{ color: TEXT_MUTED, fontSize: "0.72rem", marginLeft: 7, whiteSpace: "nowrap" }}>{[countText(u), md(u.date)].filter(Boolean).join("・")}</span>
              </span>
              {p.show && (
                <button type="button" aria-label={`${u.label}の準備を足す`} onClick={() => onPrepare(p.title, u.date)} style={{ flexShrink: 0, background: "transparent", border: "none", color: ACCENT, fontSize: "0.74rem", padding: "8px 2px", whiteSpace: "nowrap" }}>
                  ＋準備
                </button>
              )}
              <span style={{ flexShrink: 0, padding: "6px 0", fontSize: "0.8rem", fontWeight: 700, color: ACCENT, whiteSpace: "nowrap" }}>{left(u)}</span>
            </div>
          );
        })}
      </section>
    );
  return (
    <section aria-label="もうすぐ来る日" style={{ marginBottom: 14, background: SURFACE, border: `1px solid ${ACCENT}44`, borderRadius: 12, overflow: "hidden" }}>
      {list.map((u, i) => {
        const p = prepare(u);
        return (
          <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderTop: i ? `1px solid ${LINE}` : "none" }}>
            <span style={{ fontSize: "1rem" }}>{u.kind === "birthday" ? "🎂" : "🎉"}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: "0.88rem", color: TEXT_MAIN, lineHeight: 1.4, overflowWrap: "anywhere" }}>
              {u.label}
              {countText(u) && <span style={{ color: TEXT_SUB, fontSize: "0.78rem", marginLeft: 6 }}>{countText(u)}</span>}
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>
                {dayText(u.date)}
                {p.show && (
                  <button type="button" onClick={() => onPrepare(p.title, u.date)} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.72rem", padding: "2px 8px" }}>
                    ＋ 準備を足す
                  </button>
                )}
              </span>
            </span>
            <span style={{ flexShrink: 0, fontSize: "0.78rem", fontWeight: 700, color: u.daysLeft <= 1 ? ACCENT : TEXT_SUB }}>{left(u)}</span>
          </div>
        );
      })}
    </section>
  );
};

export default SoonEvents;
