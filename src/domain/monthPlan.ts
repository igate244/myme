// src/domain/monthPlan.ts — 月初の作戦会議（2026-12-20 夜、本人の提案）
//
// 押したときだけ、次の1か月について
//   * 過去の同じ月の日記（要約があれば要約、なければ本文の頭）＋その日の調子・インプット
//   * これから（その年の家族の節目・その月から3か月以内のやりたいこと・手紙）
//   * やること（その月に期限があるもの・くり返し）
// をまとめて Gemini に渡し、見通しと提案を出す。提案は1タップで「やること」か「これから（やりたいこと）」に入れられる。
// 日記の弱点「書いて満足して未来に活かせない」を、過去ログと未来年表の橋渡しで埋めるのがねらい。保存は設定 monthPlan。
import type { DiaryEntry, TodoItem } from "./models";
import type { Ask } from "./aiDiary";
import { indexLine, type DiaryIndex } from "./diaryIndex";
import { repeatLabel } from "./todos";

export interface PlanProposal {
  kind: "todo" | "bucket";
  title: string;
  /** YYYY-MM-DD（あれば） */
  due?: string;
  why?: string;
  /** 入れたら true */
  added?: boolean;
}

export interface MonthPlan {
  /** 対象の月 YYYY-MM */
  month: string;
  date: string;
  outlook: string;
  points: string[];
  proposals: PlanProposal[];
}

/** 作戦会議の対象の月：10日までは今月、それより後は来月 */
export const targetMonth = (today: string): string => {
  const [y, m, d] = today.split("-").map(Number);
  if (d <= 10) return today.slice(0, 7);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

export const monthLabel = (month: string): string => `${Number(month.slice(0, 4))}年${Number(month.slice(5, 7))}月`;

/** 過去の同じ月の日記の行（要約優先）。年ごとに上限を設けて重くならないように */
export const pastSameMonth = (month: string, entries: DiaryEntry[], idx: DiaryIndex, notes: Record<string, string>, perYear = 40): string[] => {
  const mm = month.slice(5, 7);
  const thisYear = month.slice(0, 4);
  const byYear = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.date.slice(5, 7) !== mm || e.date.slice(0, 4) >= thisYear || seen.has(e.id)) continue;
    seen.add(e.id);
    const y = e.date.slice(0, 4);
    const it = idx[e.id];
    const line = it ? indexLine(it, notes[e.date]) : `[${e.date}] ${e.text.replace(/\s+/g, " ").trim().slice(0, 60)}${notes[e.date] ? `｜${notes[e.date]}` : ""}`;
    const list = byYear.get(y) ?? [];
    if (list.length < perYear) list.push(line);
    byYear.set(y, list);
  }
  return [...byYear.entries()].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([, l]) => l);
};

export interface PlanContext {
  month: string;
  today: string;
  past: string[];
  /** これから：その年の節目・近いやりたいこと・手紙（1行ずつ） */
  future: string[];
  todos: TodoItem[];
}

const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "")) as T;
  } catch {
    return null;
  }
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const planMonth = async (ask: Ask, ctx: PlanContext): Promise<MonthPlan> => {
  const end = `${ctx.month}-31`;
  const todos = ctx.todos
    .filter((t) => !t.doneAt && (t.repeat || (t.due && t.due <= end)))
    .map((t) => `- ${t.title}${t.due ? `（期限 ${t.due}）` : ""}${t.repeat ? `（${repeatLabel(t.repeat)}）` : ""}`);
  const prompt =
    `今日は${ctx.today}。${monthLabel(ctx.month)}の「作戦会議」をして。一人の人（家族持ち）の記録を渡すので、この月の見通しと、今のうちにやっておくといいことを出して。\n` +
    "見るところ：\n" +
    "・過去の同じ月に毎年のように起きていること（行事・忙しさ・調子が落ちやすい・同じ悩み）\n" +
    "・これからの節目ややりたいことで、この月に動かないと間に合わないもの\n" +
    "・ToDoとの重なり\n" +
    "守ること：過去の記録にあることだけを根拠に。体調や病気を推測しない。家族の名前は記録の呼び方のまま。話し言葉で短く。\n" +
    "outlook：見通しを2〜3文。points：気づいたこと3〜5個（1文ずつ、根拠の年があれば「2023・2024年も」のように）。" +
    `proposals：この月にやるといいこと3〜6個。kind は近いうちの用事なら "todo"、人生でやりたいことなら "bucket"。due は分かれば YYYY-MM-DD（${ctx.month} の中か近く）。why は1文。\n` +
    'JSONだけで返す：{"outlook":"","points":[""],"proposals":[{"kind":"todo","title":"","due":"","why":""}]}\n\n' +
    `■ 過去の${Number(ctx.month.slice(5, 7))}月の日記（${ctx.past.length}件）\n${ctx.past.join("\n") || "（なし）"}\n\n` +
    `■ VISION（これからの節目・やりたいこと）\n${ctx.future.join("\n") || "（なし）"}\n\n` +
    `■ ToDo\n${todos.join("\n") || "（なし）"}`;
  const res = parse<{ outlook?: unknown; points?: unknown; proposals?: unknown }>(await ask([{ text: prompt }], { json: true }));
  if (!res || typeof res.outlook !== "string") throw new Error("うまく考えられなかった。もう一度押してみて");
  const str = (v: unknown, max = 200): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const proposals: PlanProposal[] = (Array.isArray(res.proposals) ? res.proposals : [])
    .map((p: Record<string, unknown>) => {
      const title = str(p?.title, 60);
      if (!title) return null;
      const due = str(p?.due, 10);
      return { kind: p?.kind === "bucket" ? "bucket" : "todo", title, due: due && DATE.test(due) ? due : undefined, why: str(p?.why) } as PlanProposal;
    })
    .filter((p): p is PlanProposal => p !== null)
    .slice(0, 6);
  return {
    month: ctx.month,
    date: ctx.today,
    outlook: res.outlook.trim(),
    points: (Array.isArray(res.points) ? res.points : []).map((p) => str(p)).filter((p): p is string => !!p).slice(0, 5),
    proposals,
  };
};

export const normalizeMonthPlan = (raw: unknown): MonthPlan | null => {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || typeof r.month !== "string" || typeof r.outlook !== "string") return null;
  return {
    month: r.month,
    date: typeof r.date === "string" ? r.date : "",
    outlook: r.outlook,
    points: Array.isArray(r.points) ? r.points.filter((p): p is string => typeof p === "string") : [],
    proposals: (Array.isArray(r.proposals) ? r.proposals : [])
      .filter((p): p is Record<string, unknown> => !!p && typeof p === "object" && typeof (p as Record<string, unknown>).title === "string")
      .map((p) => ({
        kind: p.kind === "bucket" ? "bucket" : "todo",
        title: String(p.title),
        due: typeof p.due === "string" && DATE.test(p.due) ? p.due : undefined,
        why: typeof p.why === "string" ? p.why : undefined,
        added: p.added === true,
      })),
  };
};
