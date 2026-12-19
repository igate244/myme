// src/components/todo/useTodos.ts — やることの読み書き（全部を1つにまとめて保存する。数は多くならない想定）
import { useCallback, useEffect, useRef, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { TodoItem } from "../../domain/models";

export const useTodos = () => {
  const store = useLifeStore();
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<TodoItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void store
      .getTodos()
      .then((t) => {
        if (cancelled) return;
        latest.current = t;
        setTodos(t);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!cancelled) setError("読み込みに失敗しました");
      })
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [store]);

  /** 先に画面を変えてから保存する（失敗したら戻す） */
  const update = useCallback(
    (fn: (prev: TodoItem[]) => TodoItem[]) => {
      const before = latest.current;
      const next = fn(before);
      latest.current = next;
      setTodos(next);
      store.saveTodos(next).then(
        () => setError(null),
        (e: unknown) => {
          console.error(e);
          latest.current = before;
          setTodos(before);
          setError("保存に失敗しました");
        },
      );
    },
    [store],
  );

  return { todos, loaded, error, update };
};
