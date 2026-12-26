// src/components/home/TodayTodos.tsx — ホームのToDoの欄：期限を過ぎた分と今日の分だけ、5件まで。残りは「全部見る」の先（TodoSection）
import React, { useMemo, useState } from "react";
import type { TodoItem } from "../../domain/models";
import { dueLabel, groupOf, groupTodos } from "../../domain/todos";
import { setNewIntent, type OpenFn } from "../../navigation";
import SoonEvents from "../todo/SoonEvents";
import { TodoEditor, TodoForm, TodoRow } from "../todo/TodoParts";
import { useTodoList } from "../todo/useTodoList";
import { ACCENT, errorTextStyle, LINE_2, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { homeCard } from "./parts";

const LIMIT = 5;
const line: React.CSSProperties = { display: "flex", alignItems: "center", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "10px 16px", fontSize: "0.86rem", color: TEXT_SUB };

const TodayTodos: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const list = useTodoList(today);
  const { todos, loaded, error, composing, setComposing, editing, setEditing } = list;
  /** ここで済みにしたもの。ホームを離れるまでは、線を引いてその場に残す（押しまちがえても戻せる） */
  const [doneHere, setDoneHere] = useState<string[]>([]);
  /** ホームに出ない日に足したとき、どこへ入ったかを1行出す */
  const [added, setAdded] = useState<string | null>(null);

  const now = useMemo(() => {
    const back = new Map(todos.map((t) => [t.id, t]));
    return groupTodos(
      todos.filter((t) => !t.doneAt || doneHere.includes(t.id)).map((t) => ({ ...t, doneAt: undefined })),
      today,
    )
      .filter((g) => g.key === "overdue" || g.key === "today")
      .flatMap((g) => g.items.map((t) => back.get(t.id) ?? t));
  }, [todos, doneHere, today]);
  let open = 0;
  const shown = now.filter((t) => t.doneAt || (open += 1) <= LIMIT);
  const hidden = Math.max(0, open - LIMIT);
  const later = todos.filter((t) => !t.doneAt).length - open;

  const toggle = (t: TodoItem): void => {
    if (!t.doneAt) setDoneHere((p) => (p.includes(t.id) ? p : [...p, t.id]));
    list.toggle(t);
  };
  const add = (item: TodoItem): void => {
    list.add(item);
    const where = groupOf(item, today);
    setAdded(where === "overdue" || where === "today" ? null : `「${item.title}」を${item.due ? dueLabel(item.due, today) : "いつでも"}に足した`);
  };
  return (
    <section aria-label="今日のToDo" style={{ ...homeCard, padding: 0, overflow: "hidden" }}>
      <SoonEvents inCard today={today} todos={todos} onPrepare={(title, due) => setComposing({ first: { title, due } })} />
      {error && <p style={{ ...errorTextStyle, margin: 0, padding: "10px 16px" }}>{error}</p>}
      {!loaded ? (
        <p style={{ margin: 0, padding: "12px 16px", fontSize: "0.86rem", color: TEXT_MUTED }}>読み込み中…</p>
      ) : shown.length === 0 ? (
        <p style={{ margin: 0, padding: "12px 16px", fontSize: "0.86rem", color: TEXT_MUTED, borderBottom: `1px solid ${LINE_2}` }}>今日のToDoはない</p>
      ) : (
        shown.map((t) => (
          <TodoRow
            key={t.id}
            item={t}
            done={Boolean(t.doneAt)}
            today={today}
            last={false}
            pad="9px 16px"
            onToggle={() => toggle(t)}
            onEdit={() => setEditing(t)}
            onReview={() => {
              setNewIntent("coreReview");
              onOpen("jibun");
            }}
          />
        ))
      )}
      {composing ? (
        <div style={{ padding: "10px 14px 6px" }}>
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
      ) : (
        <button type="button" onClick={() => setComposing({ first: null })} style={line}>
          <span aria-hidden style={{ color: ACCENT, fontSize: "1.1rem", lineHeight: 1, width: 19, textAlign: "center", marginRight: 11 }}>＋</span>
          ToDoを足す
        </button>
      )}
      {added && <p role="status" style={{ margin: 0, padding: "0 16px 8px", fontSize: "0.76rem", color: ACCENT, overflowWrap: "anywhere" }}>{added}</p>}
      <button type="button" onClick={() => onOpen("todo")} style={{ ...line, borderTop: `1px solid ${LINE_2}`, fontSize: "0.78rem", color: TEXT_MUTED }}>
        <span style={{ flex: 1 }}>{[hidden > 0 && `ほか${hidden}件`, later > 0 && `明日から先 ${later}件`].filter(Boolean).join("・")}</span>
        <span style={{ color: ACCENT, whiteSpace: "nowrap" }}>全部見る ›</span>
      </button>
      {editing && <TodoEditor item={editing} today={today} onSave={list.save} onDelete={() => list.remove(editing.id)} onClose={() => setEditing(null)} />}
    </section>
  );
};

export default TodayTodos;
