// src/domain/todos.ts — やること（近いうちにやること）の並べ方（テスト済みの純粋関数）
import type { TodoItem, TodoRepeat } from "./models";

const pad = (n: number): string => String(n).padStart(2, "0");
const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string): Date => new Date(`${s}T00:00:00`);

export const addDays = (date: string, days: number): string => {
  const d = parse(date);
  d.setDate(d.getDate() + days);
  return ymd(d);
};

/** 今週末（次の土曜。土日なら今日） */
export const weekend = (today: string): string => {
  const day = parse(today).getDay();
  if (day === 6 || day === 0) return today;
  return addDays(today, 6 - day);
};

/** 今週の終わり（日曜） */
const endOfWeek = (today: string): string => {
  const day = parse(today).getDay();
  return addDays(today, day === 0 ? 0 : 7 - day);
};

/** 今月の終わり */
export const endOfMonth = (today: string): string => {
  const d = parse(today);
  return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
};

export type TodoGroupKey = "overdue" | "today" | "tomorrow" | "week" | "month" | "later" | "anytime";

export const GROUP_LABEL: Record<TodoGroupKey, string> = {
  overdue: "期限を過ぎた",
  today: "今日",
  tomorrow: "明日",
  week: "今週",
  month: "今月",
  later: "もっと先",
  anytime: "いつでも",
};

export const groupOf = (t: TodoItem, today: string): TodoGroupKey => {
  if (!t.due) return "anytime";
  if (t.due < today) return "overdue";
  if (t.due === today) return "today";
  if (t.due === addDays(today, 1)) return "tomorrow";
  if (t.due <= endOfWeek(today)) return "week";
  if (t.due <= endOfMonth(today)) return "month";
  return "later";
};

const ORDER: TodoGroupKey[] = ["overdue", "today", "tomorrow", "week", "month", "later", "anytime"];

/** まだのものを期限ごとにまとめる（期限が近い順、同じ日なら足した順） */
export const groupTodos = (todos: TodoItem[], today: string): Array<{ key: TodoGroupKey; label: string; items: TodoItem[] }> => {
  const open = todos.filter((t) => !t.doneAt);
  return ORDER.map((key) => ({
    key,
    label: GROUP_LABEL[key],
    items: open
      .filter((t) => groupOf(t, today) === key)
      .sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important)) || (a.due ?? "").localeCompare(b.due ?? "") || a.createdAt - b.createdAt),
  })).filter((g) => g.items.length > 0);
};

/** 済んだもの（最近済んだ順、days 日以内） */
export const recentDone = (todos: TodoItem[], today: string, days = 14): TodoItem[] => {
  const from = addDays(today, -days);
  return todos.filter((t) => t.doneAt && t.doneAt >= from).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!) || b.createdAt - a.createdAt);
};

/** 今日まで（期限切れ＋今日）のまだのもの */
export const dueNow = (todos: TodoItem[], today: string): TodoItem[] => todos.filter((t) => !t.doneAt && t.due && t.due <= today);

/** 期限の短い表示：「今日」「明日」「土曜」「12/24」「2027/1/3」 */
export const dueLabel = (due: string, today: string): string => {
  if (due === today) return "今日";
  if (due === addDays(today, 1)) return "明日";
  if (due === addDays(today, -1)) return "昨日";
  const d = parse(due);
  if (due > today && due <= addDays(today, 6)) return `${"日月火水木金土"[d.getDay()]}曜`;
  return due.slice(0, 4) === today.slice(0, 4) ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};

/* ------------------------------------------------------------ くり返し（2026-12-20） */

const WEEK = "日月火水木金土";

/** その日がくり返しの日か（毎月31日なら、31日が無い月は月末） */
const matches = (r: TodoRepeat, date: string): boolean => {
  const d = parse(date);
  if (r.kind === "week") return r.days.includes(d.getDay());
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (r.kind === "month") return d.getDate() === Math.min(r.day, last);
  const [m, day] = r.md.split("-").map(Number);
  return d.getMonth() + 1 === m && d.getDate() === Math.min(day, new Date(d.getFullYear(), m, 0).getDate());
};

/** date 以降で最初のくり返しの日 */
export const firstOnOrAfter = (r: TodoRepeat, date: string): string => {
  let cur = date;
  for (let i = 0; i < 800; i += 1) {
    if (matches(r, cur)) return cur;
    cur = addDays(cur, 1);
  }
  return date;
};

/** 済みにしたときの次の回：期限と今日の遅いほうより後の、最初のくり返しの日 */
export const nextDue = (r: TodoRepeat, due: string | undefined, today: string): string => {
  const base = due && due > today ? due : today;
  return firstOnOrAfter(r, addDays(base, 1));
};

export const repeatLabel = (r: TodoRepeat): string => {
  if (r.kind === "week") return r.days.length === 7 ? "毎日" : `毎週 ${r.days.map((d) => WEEK[d]).join("・")}`;
  if (r.kind === "month") return r.day >= 31 ? "毎月 末日" : `毎月 ${r.day}日`;
  const [m, d] = r.md.split("-").map(Number);
  return `毎年 ${m}/${d}`;
};

/** 済みにする。くり返しなら次の回を足す */
export const completeTodo = (todos: TodoItem[], id: string, today: string, makeId: () => string): TodoItem[] => {
  const t = todos.find((x) => x.id === id);
  if (!t || t.doneAt) return todos;
  if (!t.repeat) return todos.map((x) => (x.id === id ? { ...x, doneAt: today } : x));
  const next: TodoItem = { id: makeId(), title: t.title, due: nextDue(t.repeat, t.due, today), repeat: t.repeat, createdAt: Date.now() };
  if (t.important) next.important = true;
  if (t.link) next.link = t.link;
  return [...todos.map((x) => (x.id === id ? { ...x, doneAt: today, nextId: next.id } : x)), next];
};

/** 済みを取り消す。くり返しで足した次の回が手つかずなら消す */
export const uncompleteTodo = (todos: TodoItem[], id: string): TodoItem[] => {
  const t = todos.find((x) => x.id === id);
  if (!t || !t.doneAt) return todos;
  const spawned = t.nextId ? todos.find((x) => x.id === t.nextId) : undefined;
  return todos
    .filter((x) => !(spawned && x.id === spawned.id && !spawned.doneAt))
    .map((x) => {
      if (x.id !== id) return x;
      const { doneAt: _d, nextId: _n, ...rest } = x;
      return rest;
    });
};

/**
 * COREの年1見直しのToDo（本人の誕生日の前の日に毎年。2026-12-21 本人の指定）。
 * まだ足していなくて、誕生日がわかっていれば足すものを返す。足すべきでなければ null
 */
export const coreReviewTodo = (md: string | null, today: string, todos: TodoItem[], makeId: () => string): TodoItem | null => {
  if (!md) return null;
  if (todos.some((t) => t.link === "coreReview" && !t.doneAt)) return null;
  const repeat: TodoRepeat = { kind: "year", md };
  return { id: makeId(), title: "COREの見直し（今年の答えを残す）", due: firstOnOrAfter(repeat, today), repeat, link: "coreReview", createdAt: Date.now() };
};
