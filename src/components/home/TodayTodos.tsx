// src/components/home/TodayTodos.tsx — ホームのToDoの欄：期限を過ぎた分と今日の分を5件まで。今日の分が無いときは、先の分を近い順に3件（2026-12-26）
// 残りは「全部」の先（TodoSection）。children は同じカードの下のはしに出す（買い物メモ）
import React, { useEffect, useMemo, useState } from "react";
import type { TodoItem } from "../../domain/models";
import { dueLabel, groupOf, groupTodos } from "../../domain/todos";
import { setNewIntent, type OpenFn } from "../../navigation";
import SoonEvents from "../todo/SoonEvents";
import { TodoEditor, TodoForm, TodoRow } from "../todo/TodoParts";
import { useTodoList } from "../todo/useTodoList";
import { ACCENT, errorTextStyle, TEXT_MUTED } from "../uiStyles";
import { homeCard, Icon } from "./parts";

const LIMIT = 5;
const NEXT = 3;
const headButton: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 4, background: "transparent", border: "none", padding: "10px 7px", fontSize: "0.8rem", color: ACCENT, whiteSpace: "nowrap", flexShrink: 0 };

interface Props {
  today: string;
  onOpen: OpenFn;
  /** 誕生日のカードの「＋準備」から来た、書きかけのToDo。受け取ったら onPrepared */
  prepare: { title: string; due: string } | null;
  onPrepared: () => void;
  children?: React.ReactNode;
}

const TodayTodos: React.FC<Props> = ({ today, onOpen, prepare, onPrepared, children }) => {
  const list = useTodoList(today);
  const { todos, loaded, error, composing, setComposing, editing, setEditing } = list;
  /** ここで済みにしたもの。ホームを離れるまでは、線を引いてその場に残す（押しまちがえても戻せる） */
  const [doneHere, setDoneHere] = useState<string[]>([]);
  /** ホームに出ない日に足したとき、どこへ入ったかを1行出す */
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    if (!prepare) return;
    setComposing({ first: prepare });
    onPrepared();
  }, [prepare, onPrepared, setComposing]);

  const { now, ahead } = useMemo(() => {
    const back = new Map(todos.map((t) => [t.id, t]));
    const groups = groupTodos(
      todos.filter((t) => !t.doneAt || doneHere.includes(t.id)).map((t) => ({ ...t, doneAt: undefined })),
      today,
    );
    const real = (list: typeof groups): TodoItem[] => list.flatMap((g) => g.items.map((t) => back.get(t.id) ?? t));
    const isNow = (g: (typeof groups)[number]): boolean => g.key === "overdue" || g.key === "today";
    return { now: real(groups.filter(isNow)), ahead: real(groups.filter((g) => !isNow(g))) };
  }, [todos, doneHere, today]);
  const open = now.filter((t) => !t.doneAt).length;
  const limit = open === LIMIT + 1 ? open : LIMIT; // 「ほか1件」と書くくらいなら、そのまま出す
  let count = 0;
  const shown = now.filter((t) => t.doneAt || (count += 1) <= limit);
  const hidden = Math.max(0, open - limit);
  const later = ahead.filter((t) => !t.doneAt).length;
  // 今日の分が無いときだけ、先の分を出す。ここで済みにしたものは、線を引いて残す
  let coming = 0;
  const next = open > 0 ? [] : ahead.filter((t) => t.doneAt || (coming += 1) <= NEXT);
  const finished = todos.some((t) => t.doneAt === today);

  const toggle = (t: TodoItem): void => {
    if (!t.doneAt) setDoneHere((p) => (p.includes(t.id) ? p : [...p, t.id]));
    list.toggle(t);
  };
  const add = (item: TodoItem): void => {
    list.add(item);
    const where = groupOf(item, today);
    const seen = (where === "overdue" || where === "today") && open <= LIMIT;
    setAdded(seen ? null : `「${item.title}」を${item.due ? dueLabel(item.due, today) : "いつでも"}に足した`);
  };
  const row = (t: TodoItem, i: number, list: TodoItem[]): React.ReactNode => (
    <TodoRow
      key={t.id}
      item={t}
      done={Boolean(t.doneAt)}
      today={today}
      last={i === list.length - 1}
      pad="8px 15px"
      onToggle={() => toggle(t)}
      onEdit={() => setEditing(t)}
      onReview={() => {
        setNewIntent("coreReview");
        onOpen("jibun");
      }}
    />
  );
  const rest = open > 0 ? [hidden > 0 && `ほか${hidden}件`, later > 0 && `明日から先 ${later}件`] : [later > NEXT && `ほか${later - NEXT}件`];
  return (
    <section aria-label="今日のToDo" style={{ ...homeCard, padding: "2px 0 6px", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", padding: "0 8px 0 15px" }}>
        <strong style={{ flex: 1, minWidth: 0, fontSize: "0.92rem", fontWeight: 600 }}>
          {!loaded ? "今日" : open > 0 ? "今日" : finished ? "今日の分はおしまい" : "今日のToDoはない"}
          {open > 0 && <span style={{ fontSize: "0.74rem", fontWeight: 500, color: TEXT_MUTED, marginLeft: 8 }}>{open}件</span>}
        </strong>
        <button type="button" aria-label="ToDoを足す" onClick={() => setComposing({ first: null })} style={headButton}>
          <Icon color={ACCENT} size={16}>
            <path d="M12 5v14M5 12h14" />
          </Icon>
          足す
        </button>
        <button type="button" aria-label="ToDoを全部見る" onClick={() => onOpen("todo")} style={headButton}>
          全部 ›
        </button>
      </div>
      {composing && (
        <div style={{ padding: "0 14px 8px" }}>
          <TodoForm
            key={composing.first?.title ?? ""}
            today={today}
            first={composing.first}
            keep={list.keep}
            onAdd={add}
            onClose={() => {
              setComposing(null);
              setAdded(null);
            }}
          />
        </div>
      )}
      {added && <p role="status" style={{ margin: 0, padding: "0 16px 8px", fontSize: "0.76rem", color: ACCENT, overflowWrap: "anywhere" }}>{added}</p>}
      {error && <p style={{ ...errorTextStyle, margin: 0, padding: "4px 16px 10px" }}>{error}</p>}
      <SoonEvents inCard today={today} todos={todos} onPrepare={(title, due) => setComposing({ first: { title, due } })} />
      {!loaded && <p style={{ margin: 0, padding: "4px 16px 10px", fontSize: "0.86rem", color: TEXT_MUTED }}>読み込み中…</p>}
      {shown.map(row)}
      {next.length > 0 && <p style={{ margin: 0, padding: "2px 15px 0", fontSize: "0.72rem", color: TEXT_MUTED }}>このあと</p>}
      {next.map(row)}
      {rest.some(Boolean) && (
        <button type="button" onClick={() => onOpen("todo")} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "5px 15px 4px 47px", fontSize: "0.74rem", color: TEXT_MUTED }}>
          {rest.filter(Boolean).join("・")}
        </button>
      )}
      {children}
      {editing && <TodoEditor item={editing} today={today} onSave={list.save} onDelete={() => list.remove(editing.id)} onClose={() => setEditing(null)} />}
    </section>
  );
};

export default TodayTodos;
