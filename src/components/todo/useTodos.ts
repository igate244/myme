// src/components/todo/useTodos.ts — ToDo の読み書き
import { useCallback, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { TodoItem } from "../../domain/models";
import { todosQ } from "../../store/queries";
import { useLive } from "../../store/useLive";

const NONE: TodoItem[] = [];

export const useTodos = () => {
  const store = useLifeStore();
  const live = useLive(todosQ);
  const [saveError, setSaveError] = useState<string | null>(null);

  /**
   * 画面はその場で変わり、裏で保存する（失敗したら元に戻る）。
   * fn は「今の一覧 → 次の一覧」。保存のときにもう一度呼ばれるので、新しい id などは外で作っておくこと。
   */
  const update = useCallback(
    (fn: (prev: TodoItem[]) => TodoItem[]) => {
      store.changeTodos(fn).then(
        () => setSaveError(null),
        (e: unknown) => {
          console.error(e);
          setSaveError("保存できなかった。電波のいい所でもう一度やってみて");
        },
      );
    },
    [store],
  );

  return { todos: live.data ?? NONE, loaded: !live.loading, error: saveError ?? (live.error ? "ToDoを読み込めなかった" : null), update };
};
