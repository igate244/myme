// src/components/todo/TodoParts.tsx — ToDo の部品（足す欄・1行・直す画面）。ホームと「ToDoの全部」で同じものを使う（2026-12-26 に TodoSection から分けた）
import React, { useRef, useState } from "react";
import { addDays, dueLabel, endOfMonth, firstOnOrAfter, repeatLabel, weekend } from "../../domain/todos";
import type { TodoItem, TodoRepeat } from "../../domain/models";
import { newId } from "../../utils/id";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  SURFACE_2,
  LINE,
  LINE_2,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  DANGER_COLOR, LIT_TEXT,
} from "../uiStyles";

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
        border: `1.5px solid ${done ? ACCENT : TEXT_MUTED}`,
        background: done ? ACCENT : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "background 0.15s, border-color 0.15s",
      }}
    >
      {done && (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={LIT_TEXT} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
    </span>
  </button>
);

/** ToDoを足す欄：1行書いて、期限・くり返し・重要を選ぶ。first があれば、その題名と日で書き始める */
export const TodoForm: React.FC<{
  today: string;
  first: { title: string; due: string } | null;
  /** 書きかけ（戻るで閉じても残る。「閉じる」で消える） */
  keep: { current: string };
  onAdd: (item: TodoItem) => void;
  onClose: () => void;
}> = ({ today, first, keep, onAdd, onClose }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setTextNow] = useState(first?.title ?? keep.current);
  const setText = (v: string): void => {
    keep.current = v;
    setTextNow(v);
  };
  const [due, setDue] = useState<DueChoice>(first ? "date" : "none");
  const [date, setDate] = useState(first?.due ?? "");
  const [repeat, setRepeat] = useState<TodoRepeat | null>(null);
  const [important, setImportant] = useState(false);
  const add = (): void => {
    const title = text.trim();
    if (!title) return;
    const item: TodoItem = { id: newId(), title, createdAt: Date.now() };
    const d = repeat ? firstOnOrAfter(repeat, today) : choiceDate(due, today, date);
    if (d) item.due = d;
    if (repeat) item.repeat = repeat;
    if (important) item.important = true;
    onAdd(item);
    setText("");
    setImportant(false);
    // 続けて足せるよう、期限と入力欄はそのまま
    inputRef.current?.focus();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      style={{ display: "flex", flexDirection: "column", gap: 6 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: SURFACE_2, border: `1px solid ${LINE_2}`, borderRadius: 12, padding: "2px 4px 2px 12px" }}>
        <span style={{ color: ACCENT, fontSize: "1.05rem", lineHeight: 1 }}>＋</span>
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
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
          keep.current = "";
          onClose();
        }}
        style={{ alignSelf: "flex-end", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", padding: "2px 4px" }}
      >
        閉じる
      </button>
    </form>
  );
};

/** ToDo の1行。左の丸で済み、文字を押すと直す画面 */
export const TodoRow: React.FC<{ item: TodoItem; done: boolean; today: string; last: boolean; pad?: string; onToggle: () => void; onEdit: () => void; onReview: () => void }> = ({ item: t, done: d, today, last, pad = "8px 12px", onToggle, onEdit, onReview }) => {
  const overdue = !d && t.due !== undefined && t.due < today;
  const imp = Boolean(t.important) && !d;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: pad,
        borderBottom: last ? "none" : `1px solid ${LINE}`,
        opacity: d ? 0.5 : 1,
        transition: "opacity 0.3s",
        background: imp ? `${IMPORTANT}1a` : "transparent",
        boxShadow: imp ? `inset 3px 0 0 ${IMPORTANT}` : "none",
      }}
    >
      <Check done={d} onClick={onToggle} label={d ? `${t.title}をまだにする` : `${t.title}を済みにする`} />
      <button
        type="button"
        onClick={onEdit}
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
          onClick={onReview}
          style={{ flexShrink: 0, background: "transparent", border: `1px solid ${ACCENT}66`, borderRadius: 999, color: ACCENT, fontSize: "0.72rem", padding: "3px 9px" }}
        >
          開く ›
        </button>
      )}
    </div>
  );
};

export const TodoEditor: React.FC<{ item: TodoItem; today: string; onSave: (t: TodoItem) => void; onDelete: () => void; onClose: () => void }> = ({ item, today, onSave, onDelete, onClose }) => {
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
