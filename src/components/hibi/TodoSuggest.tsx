// src/components/hibi/TodoSuggest.tsx — 日記から「ToDo」候補（Gemini）
// 保存した日記に、これからやることが書いてあれば出す。端末に控えて、足すか閉じるまで残す
import React, { useState } from "react";
import { todoCandidates, type TodoCandidate } from "../../domain/aiDiary";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry, TodoItem } from "../../domain/models";
import { addDays, dueLabel } from "../../domain/todos";
import { askGemini } from "../../infrastructure/gemini";
import { todosQ } from "../../store/queries";
import { newId } from "../../utils/id";
import { ACCENT, LINE, TEXT_MAIN, TEXT_MUTED, cardLabelStyle, secondaryButtonStyle } from "../uiStyles";

type Suggest = { date: string; items: TodoCandidate[] };
const KEY = "myme.todoSuggest";

export const useTodoSuggest = (geminiKey: string, today: string) => {
  const store = useLifeStore();
  const [suggest, setSuggest] = useState<Suggest | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "null") as Suggest | null;
    } catch {
      return null;
    }
  });
  const keep = (v: Suggest | null): void => {
    const next = v && v.items.length > 0 ? v : null;
    setSuggest(next);
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      /* 控えられなくても出せる */
    }
  };
  /** 保存した日記から探す（本文が変わったときだけ。4日より前の日記は見ない） */
  const find = (e: DiaryEntry, beforeText: string | undefined): void => {
    if (!geminiKey || !e.text.trim() || e.text === beforeText || e.date < addDays(today, -3)) return;
    void store
      .get(todosQ)
      .then((todos) => todoCandidates((parts, opts) => askGemini(geminiKey, parts, opts), e, today, todos))
      .then((items) => items.length > 0 && keep({ date: e.date, items }))
      .catch((err: unknown) => console.error(err));
  };
  const add = (c: TodoCandidate): void => {
    const item: TodoItem = { id: newId(), title: c.title, createdAt: Date.now() };
    if (c.due) item.due = c.due;
    keep(suggest ? { ...suggest, items: suggest.items.filter((x) => x !== c) } : null);
    store.changeTodos((list) => [...list, item]).catch((e: unknown) => {
      console.error(e);
      keep(suggest);
      window.alert("ToDoに足せなかった。電波のいい所でもう一度やってみて");
    });
  };
  return { suggest, find, add, close: () => keep(null) };
};

export const TodoSuggest: React.FC<{ items: TodoCandidate[]; today: string; onAdd: (c: TodoCandidate) => void; onClose: () => void }> = ({ items, today, onAdd, onClose }) => (
  <div style={{ border: `1px solid ${ACCENT}55`, borderRadius: 14, padding: "10px 12px", marginBottom: 18 }}>
    <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
      <span style={{ ...cardLabelStyle, marginBottom: 0, color: ACCENT }}>日記から「ToDo」候補</span>
      <button type="button" onClick={() => onClose()} style={{ marginLeft: "auto", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.78rem" }}>
        閉じる
      </button>
    </div>
    {items.map((c) => (
      <div key={c.title} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: `1px solid ${LINE}` }}>
        <span style={{ flex: 1, fontSize: "0.9rem", color: TEXT_MAIN }}>
          {c.title}
          {c.due && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginLeft: 6 }}>{dueLabel(c.due, today)}</span>}
        </span>
        <button type="button" onClick={() => onAdd(c)} style={{ ...secondaryButtonStyle, padding: "4px 12px", fontSize: "0.8rem" }}>
          足す
        </button>
      </div>
    ))}
  </div>
);
