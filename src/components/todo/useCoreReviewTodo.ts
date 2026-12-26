// src/components/todo/useCoreReviewTodo.ts — 自分の説明書の年1見直し
// 本人の誕生日の前の日に毎年くり返すToDoを、一度だけ自動で足す（消したら足し直さない）
import { useEffect } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { dayBeforeBirthday } from "../../domain/selfQA";
import { coreReviewTodo } from "../../domain/todos";
import { profileQ, selfQAQ } from "../../store/queries";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";

let running = false;

export const useCoreReviewTodo = (loaded: boolean): void => {
  const store = useLifeStore();
  useEffect(() => {
    if (!loaded || running) return;
    running = true;
    void (async () => {
      if ((await store.get(selfQAQ)).reviewTodoAdded) return;
      const birth = (await store.get(profileQ))?.birthDate;
      const md = birth ? dayBeforeBirthday(birth) : null;
      if (!md) return;
      const id = newId();
      await store.changeTodos((list) => {
        const item = coreReviewTodo(md, getTodayString(), list, () => id);
        return item ? [...list, item] : list;
      });
      await store.changeSelfQA((qa) => ({ ...qa, reviewTodoAdded: true }));
    })()
      .catch((e: unknown) => console.error(e))
      .finally(() => {
        running = false;
      });
  }, [loaded, store]);
};
