// src/domain/todos.ts — やること（近いうちにやること）の並べ方（テスト済みの純粋関数）
import type { TodoItem } from "./models";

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
      .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "") || a.createdAt - b.createdAt),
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
