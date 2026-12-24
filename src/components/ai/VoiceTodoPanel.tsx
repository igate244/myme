// src/components/ai/VoiceTodoPanel.tsx — 声で「ToDoに入れて」と話した分を、入れる前に確かめる（2026-12-21）
// 勝手には入れない。チェックと題名・期限を直してから「ToDoに入れる」。
import React, { useState } from "react";
import type { VoiceTodo } from "../../domain/aiDiary";
import type { TodoItem } from "../../domain/models";
import { dueLabel, firstOnOrAfter, repeatLabel } from "../../domain/todos";
import { newId } from "../../utils/id";
import { getTodayString } from "../../utils/dateUtils";
import { useTodos } from "../todo/useTodos";
import { inputStyle, primaryButtonStyle, secondaryButtonStyle, LINE, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

const VoiceTodoPanel: React.FC<{ todos: VoiceTodo[]; onDone: () => void }> = ({ todos, onDone }) => {
  // 読み込み前に足すと、今のToDoが消えてしまうので、読み込みを待つ
  const { update, loaded } = useTodos();
  const today = getTodayString();
  const [rows, setRows] = useState(() => todos.map((t) => ({ ...t, on: true })));
  const [added, setAdded] = useState(false);
  const add = (): void => {
    if (!loaded) return;
    const items: TodoItem[] = rows
      .filter((r) => r.on && r.title.trim())
      .map((r) => {
        const item: TodoItem = { id: newId(), title: r.title.trim(), createdAt: Date.now() };
        const due = r.repeat ? firstOnOrAfter(r.repeat, today) : r.due;
        if (due) item.due = due;
        if (r.repeat) item.repeat = r.repeat;
        return item;
      });
    if (items.length) update((prev) => [...prev, ...items]);
    setAdded(true);
    setTimeout(onDone, 1200);
  };
  return (
    <div style={{ margin: "0 12px 8px", padding: "10px 12px", border: `1px solid ${ACCENT}55`, borderRadius: 12, background: SURFACE, display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ fontSize: "0.82rem", fontWeight: 700, color: ACCENT }}>{added ? "ToDoに入れたよ" : "ToDoにも入れる？（話した中から分けた）"}</span>
      {!added &&
        rows.map((r, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, borderTop: i ? `1px solid ${LINE}` : "none", paddingTop: i ? 6 : 0 }}>
            <input type="checkbox" checked={r.on} onChange={(e) => setRows((cur) => cur.map((x, k) => (k === i ? { ...x, on: e.target.checked } : x)))} style={{ width: 18, height: 18, accentColor: ACCENT }} />
            <input value={r.title} onChange={(e) => setRows((cur) => cur.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "6px 8px", fontSize: "0.88rem", color: TEXT_MAIN }} />
            <span style={{ fontSize: "0.72rem", color: r.due || r.repeat ? TEXT_SUB : TEXT_MUTED, flexShrink: 0 }}>
              {r.repeat ? `↻${repeatLabel(r.repeat)}` : r.due ? dueLabel(r.due, today) : "いつでも"}
            </span>
          </div>
        ))}
      {!added && (
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onDone} style={{ ...secondaryButtonStyle, flex: 1, padding: "8px 0", fontSize: "0.84rem" }}>
            入れない
          </button>
          <button type="button" onClick={add} disabled={!loaded || !rows.some((r) => r.on && r.title.trim())} style={{ ...primaryButtonStyle, flex: 2, padding: "8px 0", fontSize: "0.84rem" }}>
            ToDoに入れる
          </button>
        </div>
      )}
      {!added && <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>期限は入れたあとToDoの画面で直せる</span>}
    </div>
  );
};

export default VoiceTodoPanel;
