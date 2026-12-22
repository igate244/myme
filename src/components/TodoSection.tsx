// src/components/TodoSection.tsx — ToDo（近いうちにやること。12-20 夜に本人の希望で「やること」から改名）。2026-12-20 追加。開いたら最初に出る画面（ホーム）
//
// 人生でやりたいこと（これから）とは分けた、短い用事のリスト。お手本は Things・リマインダー・Todoist（12-20 夜、本人の希望で Todoist くらいの詰まり具合に）：
//   * 上の1行に書いて「足す」。期限は「今日・明日・今週末・今月中・日付」から1つ選ぶだけ（選ばなければ「いつでも」）
//   * 左の丸を押すと済み。済んだものは下の「済んだこと」に2週間だけ見え、丸をもう一度押すと戻る
//   * 行を押すと直せる・消せる
//   * くり返し（毎週の曜日・毎月の日にち・毎年の日付）も選べる。済みにすると次の回が自動で足される（12-20 追加）
//   * 重要（2段階：！重要／ふつう）。重要は同じ見出しの中で上に、色を強く（12-20 夜追加）
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { dayBeforeBirthday } from "../domain/selfQA";
import { addDays, completeTodo, coreReviewTodo, dueLabel, endOfMonth, firstOnOrAfter, groupTodos, recentDone, repeatLabel, uncompleteTodo, weekend } from "../domain/todos";
import type { TodoItem, TodoRepeat } from "../domain/models";
import Fab from "./Fab";
import { useBackClose } from "../hooks/useBackClose";
import { setNewIntent, takeNewIntent, type OpenFn } from "../navigation";
import { newId } from "../utils/id";
import { useToday } from "../hooks/useToday";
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

/** 重要の色（2026-12-20 夜） */
const IMPORTANT = "#e8875f";

const pill = (on: boolean, color: string = ACCENT): React.CSSProperties => ({
  padding: "4px 10px",
  borderRadius: 999,
  fontSize: "0.74rem",
  border: `1px solid ${on ? color : LINE_2}`,
  background: on ? `${color}22` : "transparent",
  color: on ? color : TEXT_MUTED,
  fontWeight: on ? 700 : 500,
  whiteSpace: "nowrap",
});

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

/** 期限の欄のボタン（押しやすい大きさ） */
const bigPill: React.CSSProperties = { padding: "8px 4px", fontSize: "0.82rem", textAlign: "center", borderRadius: 10 };

/** 選んだ日付を「12/24（木）」の形で */
const dateLabel = (d: string, today: string): string => {
  const x = new Date(`${d}T00:00:00`);
  const y = d.slice(0, 4) !== today.slice(0, 4) ? `${d.slice(0, 4)}/` : "";
  return `${y}${x.getMonth() + 1}/${x.getDate()}（${WEEK[x.getDay()]}）`;
};

/** 期限（1回だけ）か、くり返しかを選ぶ欄 */
const WhenPicker: React.FC<{
  value: DueChoice;
  onChange: (c: DueChoice) => void;
  date: string;
  onDate: (d: string) => void;
  repeat: TodoRepeat | null;
  onRepeat: (r: TodoRepeat | null) => void;
  today: string;
  important: boolean;
  onImportant: (v: boolean) => void;
}> = ({ value, onChange, date, onDate, repeat, onRepeat, today, important, onImportant }) => {
  const t = new Date(`${today}T00:00:00`);
  const defaults: Record<TodoRepeat["kind"], TodoRepeat> = {
    week: { kind: "week", days: [t.getDay()] },
    month: { kind: "month", day: t.getDate() },
    year: { kind: "year", md: today.slice(5) },
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* 2段に分けて全部見えるように（横スクロールで日付・くり返すが隠れていた：2026-12-21） */}
      {!repeat && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {DUE_CHOICES.filter((c) => c.id !== "date").map((c) => (
            <button key={c.id} type="button" onClick={() => onChange(value === c.id ? "none" : c.id)} style={{ ...pill(value === c.id), ...bigPill }}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: repeat ? "1fr 1fr" : "1.4fr 1fr 1fr", gap: 6 }}>
        {!repeat && (
          // 押すとそのまま日付を選ぶ画面が開く（透明な日付の入力欄をボタンに重ねる）
          <label style={{ ...pill(value === "date" && Boolean(date)), ...bigPill, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
            📅 {value === "date" && date ? dateLabel(date, today) : "日付を選ぶ"}
            <input
              type="date"
              aria-label="期限の日付"
              value={value === "date" ? date : ""}
              min={today}
              onChange={(e) => {
                const v = e.target.value;
                onDate(v);
                onChange(v ? "date" : "none");
              }}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {
                  /* 古いブラウザはそのまま開く */
                }
              }}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, border: "none", padding: 0, margin: 0 }}
            />
          </label>
        )}
        <button type="button" onClick={() => onRepeat(repeat ? null : defaults.week)} style={{ ...pill(Boolean(repeat)), ...bigPill }}>
          ↻ くり返す
        </button>
        <button type="button" onClick={() => onImportant(!important)} style={{ ...pill(important, IMPORTANT), ...bigPill }}>
          ！重要
        </button>
      </div>
      {repeat && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", border: `1px solid ${LINE}`, borderRadius: 12 }}>
          <div style={{ display: "flex", gap: 6 }}>
            {(["week", "month", "year"] as const).map((k) => (
              <button key={k} type="button" onClick={() => onRepeat(repeat.kind === k ? repeat : defaults[k])} style={pill(repeat.kind === k)}>
                {k === "week" ? "毎週" : k === "month" ? "毎月" : "毎年"}
              </button>
            ))}
          </div>
          {repeat.kind === "week" && (
            <div style={{ display: "flex", gap: 4 }}>
              {WEEK.map((w, i) => {
                const on = repeat.days.includes(i);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      const days = on ? repeat.days.filter((d) => d !== i) : [...repeat.days, i].sort();
                      if (days.length > 0) onRepeat({ kind: "week", days });
                    }}
                    style={{ ...pill(on), flex: 1, padding: "7px 0", textAlign: "center" }}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          )}
          {repeat.kind === "month" && (
            <select value={repeat.day} onChange={(e) => onRepeat({ kind: "month", day: Number(e.target.value) })} style={{ ...inputStyle, padding: "8px 10px", fontSize: "0.9rem" }}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d === 31 ? "末日" : `${d}日`}
                </option>
              ))}
            </select>
          )}
          {repeat.kind === "year" && (
            <input
              type="date"
              value={`${today.slice(0, 4)}-${repeat.md}`}
              onChange={(e) => e.target.value && onRepeat({ kind: "year", md: e.target.value.slice(5) })}
              style={{ ...inputStyle, padding: "8px 10px", fontSize: "0.9rem" }}
            />
          )}
          <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>
            {repeatLabel(repeat)}。次は {dueLabel(firstOnOrAfter(repeat, today), today)}
          </span>
        </div>
      )}
    </div>
  );
};

const Check: React.FC<{ done: boolean; onClick: () => void; label: string }> = ({ done, onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    style={{ width: 40, height: 40, margin: "-10px -8px -10px -10px", flexShrink: 0, background: "transparent", border: "none", display: "flex", alignItems: "center", justifyContent: "center" }}
  >
    <span
      style={{
        width: 19,
        height: 19,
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
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#1a160f" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
    </span>
  </button>
);

const TodoSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { todos, loaded, error, update } = useTodos();
  const { user } = useAuth();
  const store = useLifeStore();
  // COREの年1見直し：本人の誕生日の前の日に毎年くり返すToDoを、一度だけ自動で足す（消したら足し直さない）
  useEffect(() => {
    if (!loaded || !user) return;
    let alive = true;
    void (async () => {
      const qa = await store.getSelfQA();
      if (qa.reviewTodoAdded || !alive) return;
      const profile = await store.getUserProfile(user.uid).catch(() => null);
      const md = profile?.birthDate ? dayBeforeBirthday(profile.birthDate) : null;
      if (!md || !alive) return;
      update((prev) => {
        const item = coreReviewTodo(md, todayString(), prev, newId);
        return item ? [...prev, item] : prev;
      });
      await store.saveSelfQA({ ...qa, reviewTodoAdded: true });
    })().catch((e: unknown) => console.error(e));
    return () => {
      alive = false;
    };
  }, [loaded, user, store, update]);
  const today = useToday(); // 開いたまま日をまたいでも「今日」がずれない
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [due, setDue] = useState<DueChoice>("none");
  const [date, setDate] = useState("");
  const [repeat, setRepeat] = useState<TodoRepeat | null>(null);
  const [important, setImportant] = useState(false);
  const [composing, setComposing] = useState(() => takeNewIntent("todo"));
  const [justDone, setJustDone] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<TodoItem | null>(null);
  useBackClose(editing !== null, () => setEditing(null));
  // 入力は右下の丸い＋から開く（2026-12-22 本人「全ページ丸に＋で統一」）。戻るで閉じる
  useBackClose(composing, () => setComposing(false));

  const groups = useMemo(
    () =>
      groupTodos(
        todos.filter((t) => !t.doneAt || justDone.includes(t.id)).map((t) => (justDone.includes(t.id) ? { ...t, doneAt: undefined } : t)),
        today,
      ),
    [todos, justDone, today],
  );
  const done = useMemo(() => recentDone(todos, today).filter((t) => !justDone.includes(t.id)), [todos, today, justDone]);
  const openCount = todos.filter((t) => !t.doneAt).length;

  const add = (): void => {
    const title = text.trim();
    if (!title) return;
    const item: TodoItem = { id: newId(), title, createdAt: Date.now() };
    const d = repeat ? firstOnOrAfter(repeat, today) : choiceDate(due, today, date);
    if (d) item.due = d;
    if (repeat) item.repeat = repeat;
    if (important) item.important = true;
    update((prev) => [...prev, item]);
    setText("");
    setImportant(false);
    // 続けて足せるよう、期限と入力欄はそのまま
    inputRef.current?.focus();
  };

  const toggle = (t: TodoItem): void => {
    if (t.doneAt) {
      update((prev) => uncompleteTodo(prev, t.id));
      return;
    }
    // 押してすぐ消えると押せたか分からないので、少しだけ済みの見た目で残してから下へ
    setJustDone((p) => [...p, t.id]);
    update((prev) => completeTodo(prev, t.id, today, newId));
    setTimeout(() => setJustDone((p) => p.filter((id) => id !== t.id)), 700);
  };

  const isDone = (t: TodoItem): boolean => justDone.includes(t.id) || Boolean(t.doneAt);

  const row = (t: TodoItem, last: boolean): React.ReactNode => {
    const d = isDone(t);
    const overdue = !d && t.due !== undefined && t.due < today;
    const imp = Boolean(t.important) && !d;
    return (
      <div
        key={t.id}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 12px",
          borderBottom: last ? "none" : `1px solid ${LINE}`,
          opacity: d ? 0.5 : 1,
          transition: "opacity 0.3s",
          background: imp ? `${IMPORTANT}1a` : "transparent",
          boxShadow: imp ? `inset 3px 0 0 ${IMPORTANT}` : "none",
        }}
      >
        <Check done={d} onClick={() => toggle(t)} label={d ? `${t.title}をまだにする` : `${t.title}を済みにする`} />
        <button
          type="button"
          onClick={() => setEditing(t)}
          style={{
            flex: 1,
            minWidth: 0,
            background: "transparent",
            border: "none",
            padding: 0,
            textAlign: "left",
            color: imp ? "#f3d2c2" : TEXT_MAIN,
            fontWeight: imp ? 700 : 400,
            fontSize: "0.9rem",
            lineHeight: 1.45,
            textDecoration: d ? "line-through" : "none",
            overflowWrap: "anywhere",
          }}
        >
          {imp && <span style={{ color: IMPORTANT, marginRight: 4 }}>！</span>}
          {t.title}
        </button>
        {(t.due || t.repeat) && (
          <span style={{ display: "flex", alignItems: "baseline", gap: 6, flexShrink: 0, fontSize: "0.7rem", whiteSpace: "nowrap" }}>
            {t.repeat && <span style={{ color: TEXT_MUTED }}>↻{repeatLabel(t.repeat).replace(" ", "")}</span>}
            {t.due && <span style={{ color: overdue ? DANGER_COLOR : t.due === today ? ACCENT : TEXT_SUB }}>{dueLabel(t.due, today)}</span>}
          </span>
        )}
        {t.link === "coreReview" && !d && (
          <button
            type="button"
            onClick={() => {
              setNewIntent("coreReview");
              onOpen("jibun");
            }}
            style={{ flexShrink: 0, background: "transparent", border: `1px solid ${ACCENT}66`, borderRadius: 999, color: ACCENT, fontSize: "0.72rem", padding: "3px 9px" }}
          >
            開く ›
          </button>
        )}
      </div>
    );
  };

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 style={{ ...pageTitleStyle, fontSize: "1.3rem" }}>ToDo</h1>
            {openCount > 0 && <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>残り {openCount}</span>}
            <button type="button" onClick={() => onOpen("settings")} style={{ ...secondaryButtonStyle, marginLeft: "auto", padding: "3px 10px", fontSize: "0.74rem" }}>
              設定
            </button>
          </div>
          {composing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
              style={{ display: "flex", flexDirection: "column", gap: 6 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: SURFACE_2, border: `1px solid ${composing ? LINE_2 : LINE}`, borderRadius: 12, padding: "2px 4px 2px 12px" }}>
                <span style={{ color: ACCENT, fontSize: "1.05rem", lineHeight: 1 }}>＋</span>
                <input
                  ref={inputRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onFocus={() => setComposing(true)}
                  placeholder="ToDoを足す"
                  enterKeyHint="done"
                  autoFocus
                  style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", color: TEXT_MAIN, fontSize: "0.95rem", padding: "7px 0" }}
                />
                {text.trim() && (
                  <button type="submit" style={{ ...primaryButtonStyle, width: "auto", padding: "5px 12px", fontSize: "0.8rem", borderRadius: 9 }}>
                    足す
                  </button>
                )}
              </div>
              <WhenPicker value={due} onChange={setDue} date={date} onDate={setDate} repeat={repeat} onRepeat={setRepeat} today={today} important={important} onImportant={setImportant} />
              <button
                type="button"
                onClick={() => {
                  setComposing(false);
                  setText("");
                }}
                style={{ alignSelf: "flex-end", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", padding: "2px 4px" }}
              >
                閉じる
              </button>
            </form>
          )}
        </div>
      </div>

      <div style={{ ...scrollAreaStyle, padding: "10px 12px" }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 40, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {!loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : groups.length === 0 ? (
            <div style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 48, lineHeight: 1.9 }}>
              <div style={{ fontSize: "1.6rem", color: TEXT_SUB, marginBottom: 6 }}>○</div>
              {todos.length === 0 ? "近いうちにやることを、右下の＋から書いておこう。" : "ToDoは全部すんだ。"}
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key} style={{ marginBottom: 12 }}>
                <span
                  style={{
                    display: "flex",
                    gap: 6,
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    color: g.key === "overdue" ? DANGER_COLOR : g.key === "today" ? ACCENT : TEXT_MUTED,
                    margin: "0 4px 4px",
                  }}
                >
                  {g.label}
                  <span style={{ fontWeight: 400, color: TEXT_MUTED }}>{g.items.length}</span>
                </span>
                <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, overflow: "hidden" }}>{g.items.map((t, i) => row(t, i === g.items.length - 1))}</div>
              </section>
            ))
          )}

          {done.length > 0 && (
            <section style={{ marginTop: 2 }}>
              <button type="button" onClick={() => setShowDone((v) => !v)} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.74rem", padding: "4px 4px 6px" }}>
                {showDone ? "▾" : "▸"} 済んだこと {done.length}
              </button>
              {showDone && <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, overflow: "hidden" }}>{done.map((t, i) => row(t, i === done.length - 1))}</div>}
            </section>
          )}
        </div>
      </div>

      {!composing && !editing && (
        <Fab
          label="ToDoを足す"
          onClick={() => {
            setComposing(true);
            setTimeout(() => inputRef.current?.focus(), 30);
          }}
        />
      )}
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
  const [repeat, setRepeat] = useState<TodoRepeat | null>(item.repeat ?? null);
  const [important, setImportant] = useState(Boolean(item.important));
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>ToDoを直す</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle} />
          <WhenPicker
            value={due}
            onChange={(c) => {
              setDue(c);
              if (c === "date" && !date) setDate(item.due ?? today);
            }}
            date={date}
            onDate={setDate}
            repeat={repeat}
            onRepeat={setRepeat}
            today={today}
            important={important}
            onImportant={setImportant}
          />
          <button
            type="button"
            disabled={!title.trim()}
            onClick={() => {
              const next: TodoItem = { ...item, title: title.trim() };
              const same = JSON.stringify(repeat) === JSON.stringify(item.repeat ?? null);
              const d = repeat ? (same && item.due ? item.due : firstOnOrAfter(repeat, today)) : choiceDate(due, today, date);
              if (d) next.due = d;
              else delete next.due;
              if (repeat) next.repeat = repeat;
              else delete next.repeat;
              if (important) next.important = true;
              else delete next.important;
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
