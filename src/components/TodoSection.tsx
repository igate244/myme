// src/components/TodoSection.tsx — やること（近いうちにやること）。2026-12-20 追加。開いたら最初に出る画面（ホーム）
//
// 人生でやりたいこと（これから）とは分けた、短い用事のリスト。お手本は Things・リマインダー・Todoist：
//   * 上の1行に書いて「足す」。期限は「今日・明日・今週末・今月中・日付」から1つ選ぶだけ（選ばなければ「いつでも」）
//   * 左の丸を押すと済み。済んだものは下の「済んだこと」に2週間だけ見え、丸をもう一度押すと戻る
//   * 行を押すと直せる・消せる
import React, { useMemo, useRef, useState } from "react";
import { addDays, dueLabel, endOfMonth, groupTodos, recentDone, weekend } from "../domain/todos";
import type { TodoItem } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { takeNewIntent, type OpenFn } from "../navigation";
import { newId } from "../utils/id";
import { todayString } from "./strategy/common";
import { useTodos } from "./todo/useTodos";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  errorTextStyle,
  SURFACE,
  SURFACE_2,
  LINE,
  LINE_2,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  DANGER_COLOR,
} from "./uiStyles";

type DueChoice = "none" | "today" | "tomorrow" | "weekend" | "month" | "date";

const choiceDate = (c: DueChoice, today: string, date: string): string | undefined =>
  c === "today" ? today : c === "tomorrow" ? addDays(today, 1) : c === "weekend" ? weekend(today) : c === "month" ? endOfMonth(today) : c === "date" ? date || undefined : undefined;

const choiceOf = (due: string | undefined, today: string): DueChoice =>
  !due ? "none" : due === today ? "today" : due === addDays(today, 1) ? "tomorrow" : due === weekend(today) ? "weekend" : due === endOfMonth(today) ? "month" : "date";

const DUE_CHOICES: Array<{ id: DueChoice; label: string }> = [
  { id: "today", label: "今日" },
  { id: "tomorrow", label: "明日" },
  { id: "weekend", label: "今週末" },
  { id: "month", label: "今月中" },
  { id: "date", label: "日付" },
];

const pill = (on: boolean): React.CSSProperties => ({
  padding: "6px 12px",
  borderRadius: 999,
  fontSize: "0.8rem",
  border: `1px solid ${on ? ACCENT : LINE_2}`,
  background: on ? `${ACCENT}22` : "transparent",
  color: on ? ACCENT : TEXT_MUTED,
  fontWeight: on ? 700 : 500,
  whiteSpace: "nowrap",
});

const DuePicker: React.FC<{ value: DueChoice; onChange: (c: DueChoice) => void; date: string; onDate: (d: string) => void }> = ({ value, onChange, date, onDate }) => (
  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
    {DUE_CHOICES.map((c) => (
      <button key={c.id} type="button" onClick={() => onChange(value === c.id ? "none" : c.id)} style={pill(value === c.id)}>
        {c.label}
      </button>
    ))}
    {value === "date" && <input type="date" value={date} onChange={(e) => onDate(e.target.value)} style={{ ...inputStyle, width: "auto", padding: "6px 10px", fontSize: "0.85rem" }} />}
  </div>
);

const Check: React.FC<{ done: boolean; onClick: () => void; label: string }> = ({ done, onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    style={{ width: 44, height: 44, margin: "-10px -8px -10px -12px", flexShrink: 0, background: "transparent", border: "none", display: "flex", alignItems: "center", justifyContent: "center" }}
  >
    <span
      style={{
        width: 22,
        height: 22,
        borderRadius: 999,
        border: `2px solid ${done ? ACCENT : LINE_2}`,
        background: done ? ACCENT : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "background 0.15s, border-color 0.15s",
      }}
    >
      {done && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1a160f" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
    </span>
  </button>
);

const TodoSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { todos, loaded, error, update } = useTodos();
  const today = todayString();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [due, setDue] = useState<DueChoice>("none");
  const [date, setDate] = useState("");
  const [composing, setComposing] = useState(() => takeNewIntent("todo"));
  const [justDone, setJustDone] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<TodoItem | null>(null);
  useBackClose(editing !== null, () => setEditing(null));

  const groups = useMemo(() => groupTodos(todos.filter((t) => !t.doneAt || justDone.includes(t.id)).map((t) => (justDone.includes(t.id) ? { ...t, doneAt: undefined } : t)), today), [todos, justDone, today]);
  const done = useMemo(() => recentDone(todos, today).filter((t) => !justDone.includes(t.id)), [todos, today, justDone]);
  const openCount = todos.filter((t) => !t.doneAt).length;

  const add = (): void => {
    const title = text.trim();
    if (!title) return;
    const item: TodoItem = { id: newId(), title, createdAt: Date.now() };
    const d = choiceDate(due, today, date);
    if (d) item.due = d;
    update((prev) => [...prev, item]);
    setText("");
    // 続けて足せるよう、期限と入力欄はそのまま
    inputRef.current?.focus();
  };

  const toggle = (t: TodoItem): void => {
    if (t.doneAt) {
      update((prev) => prev.map((x) => (x.id === t.id ? { ...x, doneAt: undefined } : x)));
      return;
    }
    // 押してすぐ消えると押せたか分からないので、少しだけ済みの見た目で残してから下へ
    setJustDone((p) => [...p, t.id]);
    update((prev) => prev.map((x) => (x.id === t.id ? { ...x, doneAt: today } : x)));
    setTimeout(() => setJustDone((p) => p.filter((id) => id !== t.id)), 700);
  };

  const isDone = (t: TodoItem): boolean => justDone.includes(t.id) || Boolean(t.doneAt);

  const row = (t: TodoItem, last: boolean): React.ReactNode => {
    const d = isDone(t);
    const overdue = !d && t.due !== undefined && t.due < today;
    return (
      <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 14px", borderBottom: last ? "none" : `1px solid ${LINE}`, opacity: d ? 0.5 : 1, transition: "opacity 0.3s" }}>
        <Check done={d} onClick={() => toggle(t)} label={d ? `${t.title}をまだにする` : `${t.title}を済みにする`} />
        <button
          type="button"
          onClick={() => setEditing(t)}
          style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", padding: 0, textAlign: "left", color: TEXT_MAIN, fontSize: "0.98rem", lineHeight: 1.5, textDecoration: d ? "line-through" : "none", overflowWrap: "anywhere" }}
        >
          {t.title}
        </button>
        {t.due && <span style={{ fontSize: "0.75rem", color: overdue ? DANGER_COLOR : TEXT_MUTED, flexShrink: 0 }}>{dueLabel(t.due, today)}</span>}
      </div>
    );
  };

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={pageTitleStyle}>やること</h1>
            {openCount > 0 && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>残り {openCount}</span>}
            <button type="button" onClick={() => onOpen("settings")} style={{ ...secondaryButtonStyle, marginLeft: "auto", padding: "6px 12px", fontSize: "0.8rem" }}>
              設定
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, background: SURFACE_2, border: `1px solid ${composing ? LINE_2 : LINE}`, borderRadius: 14, padding: "4px 6px 4px 14px" }}>
              <span style={{ color: ACCENT, fontSize: "1.2rem", lineHeight: 1 }}>＋</span>
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onFocus={() => setComposing(true)}
                placeholder="やることを足す"
                enterKeyHint="done"
                autoFocus={composing}
                style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", color: TEXT_MAIN, fontSize: "1rem", padding: "10px 0" }}
              />
              {text.trim() && (
                <button type="submit" style={{ ...primaryButtonStyle, width: "auto", padding: "8px 14px", fontSize: "0.85rem", borderRadius: 10 }}>
                  足す
                </button>
              )}
            </div>
            {composing && <DuePicker value={due} onChange={setDue} date={date} onDate={setDate} />}
          </form>
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 40, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {!loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : groups.length === 0 ? (
            <div style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 48, lineHeight: 1.9 }}>
              <div style={{ fontSize: "1.6rem", color: TEXT_SUB, marginBottom: 6 }}>○</div>
              {todos.length === 0 ? "近いうちにやることを、上の1行に書いておこう。" : "やることは全部すんだ。"}
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} style={{ marginBottom: 20 }}>
                <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.06em", color: g.key === "overdue" ? DANGER_COLOR : g.key === "today" ? ACCENT : TEXT_MUTED, margin: "0 4px 8px" }}>
                  {g.label}
                </span>
                <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, overflow: "hidden" }}>{g.items.map((t, i) => row(t, i === g.items.length - 1))}</div>
              </section>
            ))
          )}

          {done.length > 0 && (
            <section style={{ marginTop: 8 }}>
              <button type="button" onClick={() => setShowDone((v) => !v)} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.8rem", padding: "8px 4px" }}>
                {showDone ? "▾" : "▸"} 済んだこと {done.length}
              </button>
              {showDone && <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, overflow: "hidden" }}>{done.map((t, i) => row(t, i === done.length - 1))}</div>}
            </section>
          )}
        </div>
      </div>

      {editing && (
        <TodoEditor
          item={editing}
          today={today}
          onSave={(next) => {
            update((prev) => prev.map((x) => (x.id === next.id ? next : x)));
            setEditing(null);
          }}
          onDelete={() => {
            update((prev) => prev.filter((x) => x.id !== editing.id));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

const TodoEditor: React.FC<{ item: TodoItem; today: string; onSave: (t: TodoItem) => void; onDelete: () => void; onClose: () => void }> = ({ item, today, onSave, onDelete, onClose }) => {
  const [title, setTitle] = useState(item.title);
  const [due, setDue] = useState<DueChoice>(choiceOf(item.due, today));
  const [date, setDate] = useState(item.due ?? "");
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>やることを直す</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle} />
          <DuePicker value={due} onChange={(c) => { setDue(c); if (c === "date" && !date) setDate(item.due ?? today); }} date={date} onDate={setDate} />
          <button
            type="button"
            disabled={!title.trim()}
            onClick={() => {
              const next: TodoItem = { ...item, title: title.trim() };
              const d = choiceDate(due, today, date);
              if (d) next.due = d;
              else delete next.due;
              onSave(next);
            }}
            style={primaryButtonStyle}
          >
            保存する
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
              やめる
            </button>
            <button type="button" onClick={onDelete} style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}66` }}>
              消す
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TodoSection;
