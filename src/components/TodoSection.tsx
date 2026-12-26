// src/components/TodoSection.tsx — ToDoの全部（#/todo）。ホームの「全部見る」から開く（2026-12-26 までは、これが開いたら最初に出る画面だった）
//
// 人生でやりたいこと（VISION）とは分けた、短い用事のリスト。お手本は Things・リマインダー・Todoist（12-20 夜、本人の希望で Todoist くらいの詰まり具合に）：
//   * 右下の＋で1行書いて「足す」。期限は「今日・明日・今週末・今月中・日付」から1つ選ぶだけ（選ばなければ「いつでも」）
//   * 左の丸を押すと済み。済んだものは下の「済んだこと」に2週間だけ見え、丸をもう一度押すと戻る
//   * 行を押すと直せる・消せる
//   * くり返し（毎週の曜日・毎月の日にち・毎年の日付）も選べる。済みにすると次の回が自動で足される（12-20 追加）
//   * 重要（2段階：！重要／ふつう）。重要は同じ見出しの中で上に、色を強く（12-20 夜追加）
import React, { useMemo, useState } from "react";
import { groupTodos, recentDone } from "../domain/todos";
import type { TodoItem } from "../domain/models";
import Fab from "./Fab";
import { setNewIntent, type OpenFn } from "../navigation";
import { useToday } from "../hooks/useToday";
import { useTarget } from "../hooks/useTarget";
import SearchButton from "./search/SearchButton";
import SectionHeader from "./SectionHeader";
import ShopMemo from "./todo/ShopMemo";
import SoonEvents from "./todo/SoonEvents";
import { TodoEditor, TodoForm, TodoRow } from "./todo/TodoParts";
import { useTodoList } from "./todo/useTodoList";
import { outerStyle, scrollAreaStyle, contentMaxWidth, errorTextStyle, SURFACE, LINE, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "./uiStyles";

const listBox: React.CSSProperties = { background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, overflow: "hidden" };

const TodoSection: React.FC<{ onOpen: OpenFn; onBack: () => void }> = ({ onOpen, onBack }) => {
  const today = useToday(); // 開いたまま日をまたいでも「今日」がずれない
  const list = useTodoList(today);
  const { todos, loaded, error, composing, setComposing, editing, setEditing } = list;
  const [justDone, setJustDone] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);

  useTarget(["todo"], loaded, (t) => {
    const item = todos.find((x) => x.id === t.id);
    if (item) setEditing(item);
  });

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

  const toggle = (t: TodoItem): void => {
    list.toggle(t);
    if (t.doneAt) return;
    // 押してすぐ消えると押せたか分からないので、少しだけ済みの見た目で残してから下へ
    setJustDone((p) => [...p, t.id]);
    setTimeout(() => setJustDone((p) => p.filter((id) => id !== t.id)), 700);
  };
  const row = (t: TodoItem, i: number, all: TodoItem[]): React.ReactNode => (
    <TodoRow
      key={t.id}
      item={t}
      done={justDone.includes(t.id) || Boolean(t.doneAt)}
      today={today}
      last={i === all.length - 1}
      onToggle={() => toggle(t)}
      onEdit={() => setEditing(t)}
      onReview={() => {
        setNewIntent("coreReview");
        onOpen("jibun");
      }}
    />
  );

  return (
    <div style={outerStyle}>
      <SectionHeader
        title="ToDo"
        onBack={onBack}
        backLabel="ホーム"
        action={
          <span style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            {openCount > 0 && <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>残り {openCount}</span>}
            <SearchButton />
          </span>
        }
      >
        {composing && <TodoForm key={composing.first?.title ?? ""} today={today} first={composing.first} keep={list.keep} onAdd={list.add} onClose={() => setComposing(null)} />}
      </SectionHeader>

      <div style={{ ...scrollAreaStyle, padding: "10px 12px" }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 40, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          <ShopMemo full style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, marginBottom: 12 }} />
          <SoonEvents today={today} todos={todos} onPrepare={(title, due) => setComposing({ first: { title, due } })} />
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
                <div style={listBox}>{g.items.map(row)}</div>
              </section>
            ))
          )}

          {done.length > 0 && (
            <section style={{ marginTop: 2 }}>
              <button type="button" onClick={() => setShowDone((v) => !v)} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.74rem", padding: "4px 4px 6px" }}>
                {showDone ? "▾" : "▸"} 済んだこと {done.length}
              </button>
              {showDone && <div style={listBox}>{done.map(row)}</div>}
            </section>
          )}
        </div>
      </div>

      {!composing && !editing && <Fab label="ToDoを足す" onClick={() => setComposing({ first: null })} />}
      {editing && <TodoEditor item={editing} today={today} onSave={list.save} onDelete={() => list.remove(editing.id)} onClose={() => setEditing(null)} />}
    </div>
  );
};

export default TodoSection;
