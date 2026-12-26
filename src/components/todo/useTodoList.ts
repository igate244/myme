// src/components/todo/useTodoList.ts — ToDo の一覧の動き（済みにする・直す・足す）。ホームと「ToDoの全部」で同じ
import { useRef, useState } from "react";
import type { TodoItem } from "../../domain/models";
import { completeTodo, uncompleteTodo } from "../../domain/todos";
import { useBackClose } from "../../hooks/useBackClose";
import { takeNewIntent } from "../../navigation";
import { newId } from "../../utils/id";
import { useCoreReviewTodo } from "./useCoreReviewTodo";
import { useTodos } from "./useTodos";

export const useTodoList = (today: string) => {
  const { todos, loaded, error, update } = useTodos();
  useCoreReviewTodo(loaded);
  /** 足す欄。first は「準備を足す」から来たときの題名と日 */
  const [composing, setComposing] = useState<{ first: { title: string; due: string } | null } | null>(() => (takeNewIntent("todo") ? { first: null } : null));
  const keep = useRef("");
  const [editing, setEditing] = useState<TodoItem | null>(null);
  useBackClose(editing !== null, () => setEditing(null));
  // 戻るで閉じる
  useBackClose(composing !== null, () => setComposing(null));

  const toggle = (t: TodoItem): void => {
    if (t.doneAt) {
      update((prev) => uncompleteTodo(prev, t.id));
      return;
    }
    const nextId = newId(); // くり返しの次の回の id
    update((prev) => completeTodo(prev, t.id, today, () => nextId));
  };
  const add = (item: TodoItem): void => update((prev) => [...prev, item]);
  const save = (next: TodoItem): void => {
    update((prev) => prev.map((x) => (x.id === next.id ? next : x)));
    setEditing(null);
  };
  const remove = (id: string): void => {
    update((prev) => prev.filter((x) => x.id !== id));
    setEditing(null);
  };
  return { todos, loaded, error, composing, keep, setComposing, editing, setEditing, toggle, add, save, remove };
};
