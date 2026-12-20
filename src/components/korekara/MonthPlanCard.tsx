// src/components/korekara/MonthPlanCard.tsx — 月初の作戦会議（これからの一番上、2026-12-20 夜）
// 押したときだけ Gemini に聞く（5円くらい）。出た提案は「＋ToDo」「＋やりたいこと」で1タップで入れられる。
import React, { useEffect, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { dayNote } from "../../domain/dailyInput";
import { finishedByDate } from "../../domain/readingLog";
import type { LifeColumn } from "../../domain/lifeline";
import { monthLabel, pastSameMonth, planMonth, targetMonth, type MonthPlan, type PlanProposal } from "../../domain/monthPlan";
import type { TodoItem } from "../../domain/models";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { loadCachedRatings } from "../../infrastructure/bodyRemote";
import { newId } from "../../utils/id";
import { useGeminiKey } from "../ai/useGeminiKey";
import { cardStyle, primaryButtonStyle, errorTextStyle, LINE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const addMonths = (month: string, n: number): string => {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const MonthPlanCard: React.FC<{ today: string; columns: LifeColumn[]; onAdded: () => void }> = ({ today, columns, onAdded }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key, loaded: keyLoaded } = useGeminiKey();
  const [plan, setPlan] = useState<MonthPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const month = targetMonth(today);

  useEffect(() => {
    store.getMonthPlan().then(setPlan, (e: unknown) => console.error(e));
  }, [store]);

  if (keyLoaded && !key) return null;
  const current = plan && plan.month === month ? plan : null;

  const run = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const [entries, idx, inputs, todos, rl] = await Promise.all([
        store.getDiary(),
        store.getDiaryIndex().catch(() => ({})),
        store.getDailyInputs().catch(() => ({})),
        store.getTodos(),
        store.getReadingLog().catch(() => ({ books: [] })),
      ]);
      const ratings = loadCachedRatings();
      const reading = finishedByDate(rl.books);
      const notes: Record<string, string> = {};
      for (const d of new Set([...Object.keys(inputs), ...Object.keys(ratings), ...Object.keys(reading)])) {
        const n = dayNote(d, inputs, ratings, reading);
        if (n) notes[d] = n;
      }
      // 日記のない日に読み終えた本も、過去の同じ月の記録に入れる
      const diaryDates = new Set(entries.map((e) => e.date));
      const mm = month.slice(5, 7);
      const readLines = Object.entries(reading)
        .filter(([d]) => d.slice(5, 7) === mm && d.slice(0, 4) < month.slice(0, 4) && !diaryDates.has(d))
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([d, r]) => `[${d}] 読み終えた：${r}`);
      // これから：その年の節目、その月から3か月以内のやりたいこと・手紙、日付のないやりたいことも少し
      const year = Number(month.slice(0, 4));
      const until = `${addMonths(month, 3)}-31`;
      const future: string[] = [];
      for (const c of columns) {
        if (c.year === year) for (const r of c.rows) for (const m of r.milestones) future.push(`- ${r.person.name}：${m.label}（${m.date.slice(0, 7)}）`);
        for (const e of c.items) {
          if (c.year === null) future.push(`- いつかやりたい：${e.title}`);
          else if (e.date && e.date <= until) future.push(`- ${e.kind === "letter" ? "手紙をひらく" : "やりたいこと"}：${e.title}（${e.date}${e.note ? `、${e.note}` : ""}）`);
        }
      }
      const next = await planMonth((parts, opts) => askGemini(key, parts, opts), {
        month,
        today,
        past: [...pastSameMonth(month, entries, idx, notes), ...readLines],
        future: future.slice(0, 40),
        todos,
      });
      setPlan(next);
      setOpen(true);
      await store.saveMonthPlan(next);
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : e instanceof Error ? e.message : "うまく考えられなかった");
    } finally {
      setBusy(false);
    }
  };

  const add = async (p: PlanProposal, i: number): Promise<void> => {
    if (!current || !user) return;
    try {
      if (p.kind === "todo") {
        const todos = await store.getTodos();
        const item: TodoItem = { id: newId(), title: p.title, createdAt: Date.now() };
        if (p.due) item.due = p.due;
        await store.saveTodos([...todos, item]);
      } else {
        await store.addBucketItem(user.uid, { title: p.title, status: "want", category: "other", deadline: p.due, detail: p.why, checklist: [] });
        onAdded();
      }
      const next = { ...current, proposals: current.proposals.map((x, j) => (j === i ? { ...x, added: true } : x)) };
      setPlan(next);
      await store.saveMonthPlan(next);
    } catch (e) {
      console.error(e);
      setError("入れられなかった");
    }
  };

  return (
    <section style={{ ...cardStyle, borderColor: `${ACCENT}55`, marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: "0.92rem", fontWeight: 700, color: TEXT_MAIN }}>作戦会議：{monthLabel(month)}</span>
        {current && (
          <button type="button" onClick={() => setOpen((v) => !v)} style={{ marginLeft: "auto", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem" }}>
            {open ? "たたむ" : "ひらく"}
          </button>
        )}
      </div>
      {!current && (
        <span style={{ display: "block", fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.7, marginTop: 4 }}>
          過去の{Number(month.slice(5, 7))}月の日記・VISIONの節目・ToDoをまとめて見て、この月の見通しと、今のうちにやることを出す。
        </span>
      )}
      {error && <p style={errorTextStyle}>{error}</p>}
      {current && open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
          <span style={{ fontSize: "0.9rem", color: TEXT_MAIN, lineHeight: 1.8, ...wrap }}>{current.outlook}</span>
          {current.points.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {current.points.map((p) => (
                <span key={p} style={{ fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.7, ...wrap }}>
                  ・{p}
                </span>
              ))}
            </div>
          )}
          {current.proposals.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
              <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>今のうちにやるといいこと</span>
              {current.proposals.map((p, i) => (
                <div key={`${p.title}-${i}`} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: "0.88rem", color: TEXT_MAIN, lineHeight: 1.6, ...wrap }}>
                    {p.title}
                    {p.due && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginLeft: 6 }}>{Number(p.due.slice(5, 7))}/{Number(p.due.slice(8, 10))}まで</span>}
                    {p.why && <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED }}>{p.why}</span>}
                  </span>
                  <button
                    type="button"
                    disabled={p.added}
                    onClick={() => void add(p, i)}
                    style={{ flexShrink: 0, fontSize: "0.76rem", padding: "4px 10px", borderRadius: 999, border: `1px solid ${p.added ? LINE : ACCENT}`, background: "transparent", color: p.added ? TEXT_MUTED : ACCENT }}
                  >
                    {p.added ? "入れた" : p.kind === "todo" ? "＋ToDo" : "＋やりたいこと"}
                  </button>
                </div>
              ))}
            </div>
          )}
          <span style={{ fontSize: "0.68rem", color: TEXT_MUTED }}>{current.date.replaceAll("-", "/")} に出した</span>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => void run()} style={{ ...primaryButtonStyle, marginTop: 10, opacity: current ? 0.85 : 1 }}>
        {busy ? "考えています…（30秒くらい）" : current ? "もう一度作戦会議する（5円くらい）" : `${Number(month.slice(5, 7))}月の作戦会議をする（5円くらい）`}
      </button>
    </section>
  );
};

export default MonthPlanCard;
