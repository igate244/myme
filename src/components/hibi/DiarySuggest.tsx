// src/components/hibi/DiarySuggest.tsx — 保存した日記からの候補（Gemini）：子どもの成長に残したい話と、これからの ToDo
//
// 保存したあとに裏で1回だけ聞く（保存も表示も待たせない）。あった日だけ、日記の下の1つの枠に出す。
// 端末に控えて、足すか閉じるまで残す。成長のほうは、閉じたら同じ日記からはもう出さない。
import React, { useMemo, useRef, useState } from "react";
import { alreadyKept, diaryCandidates, type GrowthCandidate, type TodoCandidate } from "../../domain/aiDiary";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { WorkPhoto } from "../../domain/growth";
import type { DiaryEntry, GrowthLog, TodoItem } from "../../domain/models";
import { addDays, dueLabel } from "../../domain/todos";
import { useBackClose } from "../../hooks/useBackClose";
import { askGemini } from "../../infrastructure/gemini";
import { diaryQ, familyMembersQ, growthLogsQ, todosQ } from "../../store/queries";
import { useLive, useLiveOr } from "../../store/useLive";
import { newId } from "../../utils/id";
import EntryEditor from "../kiroku/EntryEditor";
import { DiaryPick } from "../kiroku/LogPhotos";
import { diaryPhotosOf, dropLog, photoProblem, saveLogWithPhotos, stageDiaryPhoto } from "../kiroku/stagedPhotos";
import { toPeople } from "../kiroku/useFamily";
import { ACCENT, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, cardLabelStyle, glass, secondaryButtonStyle, soft } from "../uiStyles";

type Todos = { date: string; items: TodoCandidate[] };
/** logId：もう成長に入れたもの（直す・取り消すのため） */
type GrowItem = GrowthCandidate & { logId?: string; /** 残している途中（日記の写真を写している） */ busy?: boolean };
type Grows = { date: string; entryId: string; items: GrowItem[] };

const TODO_KEY = "myme.todoSuggest";
const GROW_KEY = "myme.growthSuggest";
const CLOSED_KEY = "myme.growthSuggestClosed";
const NO_LOGS: GrowthLog[] = [];
const NO_ENTRIES: DiaryEntry[] = [];

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
};
const write = (key: string, v: unknown): void => {
  try {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch {
    /* 控えられなくても出せる */
  }
};
/** 前に開いたときに入れ終わったものは、もう出さない */
const readGrows = (): Grows | null => {
  const g = read<Grows>(GROW_KEY);
  const items = Array.isArray(g?.items) ? g.items.filter((x) => !x.logId).map(({ busy: _b, ...x }) => x) : [];
  return g && items.length > 0 ? { ...g, items } : null;
};

export const useDiarySuggest = (geminiKey: string, today: string) => {
  const store = useLifeStore();
  const [todos, setTodos] = useState<Todos | null>(() => read<Todos>(TODO_KEY));
  const [grows, setGrows] = useState<Grows | null>(readGrows);
  const turn = useRef(0);
  const keepTodos = (v: Todos | null): void => {
    const next = v && v.items.length > 0 ? v : null;
    setTodos(next);
    write(TODO_KEY, next);
  };
  const keepGrows = (v: Grows | null): void => {
    const next = v && v.items.length > 0 ? v : null;
    setGrows(next);
    write(GROW_KEY, next);
  };

  /** 保存した日記から探す（本文が変わったときだけ。4日より前の日記は見ない） */
  const find = (e: DiaryEntry, beforeText: string | undefined): void => {
    if (!geminiKey || !e.text.trim() || e.text === beforeText || e.date < addDays(today, -3)) return;
    const mine = ++turn.current;
    void (async () => {
      const [list, members, logs] = await Promise.all([store.get(todosQ), store.get(familyMembersQ), store.get(growthLogsQ)]);
      const closed = (read<string[]>(CLOSED_KEY) ?? []).includes(e.id);
      const children = closed ? [] : toPeople(members).filter((p) => p.role === "child");
      const got = await diaryCandidates((parts, opts) => askGemini(geminiKey, parts, opts), e, today, list, children, logs);
      if (mine !== turn.current) return; // 待っている間に、また保存した
      if (got.todos.length > 0) keepTodos({ date: e.date, items: got.todos });
      if (got.growth.length > 0) keepGrows({ date: e.date, entryId: e.id, items: got.growth });
    })().catch((err: unknown) => console.error(err));
  };

  const addTodo = (c: TodoCandidate): void => {
    const item: TodoItem = { id: newId(), title: c.title, createdAt: Date.now() };
    if (c.due) item.due = c.due;
    keepTodos(todos ? { ...todos, items: todos.items.filter((x) => x !== c) } : null);
    store.changeTodos((list) => [...list, item]).catch((e: unknown) => {
      console.error(e);
      keepTodos(todos);
      window.alert("ToDoに足せなかった。電波のいい所でもう一度やってみて");
    });
  };
  const mark = (c: GrowItem, logId: string | undefined, busy?: boolean): void => {
    setGrows((cur) => {
      const next = cur && { ...cur, items: cur.items.map((x) => (x.childId === c.childId && x.title === c.title ? { ...x, logId, busy } : x)) };
      write(GROW_KEY, next);
      return next;
    });
  };
  /** picked：一緒に残す、その日の日記の写真 */
  const addGrowth = (c: GrowItem, date: string, picked: string[] = []): void => {
    if (c.busy) return;
    const id = newId();
    mark(c, picked.length > 0 ? undefined : id, picked.length > 0);
    void (async () => {
      const photos: WorkPhoto[] = [];
      let bad: unknown = null;
      for (const r of picked) {
        try {
          photos.push(await stageDiaryPhoto(store, r, date));
        } catch (e) {
          console.warn(e);
          bad = e;
        }
      }
      try {
        await saveLogWithPhotos(store, { id, childId: c.childId, date, content: [c.title, c.detail].filter(Boolean).join("\n"), tags: c.tags, photos, createdAt: Date.now() }, true);
        mark(c, id);
      } catch (e) {
        console.error(e);
        mark(c, undefined);
        window.alert("成長に残せなかった。電波のいい所でもう一度やってみて");
        return;
      }
      if (bad) window.alert(`文は残したけれど、付けられない写真があったよ。${photoProblem(bad)}\n「直す」から、もう一度付けられるよ`);
    })();
  };
  const undoGrowth = (c: GrowItem): void => {
    const id = c.logId;
    if (!id) return;
    mark(c, undefined);
    dropLog(store, id).catch((e: unknown) => {
      console.error(e);
      mark(c, id);
      window.alert("取り消せなかった。電波のいい所でもう一度やってみて");
    });
  };
  const closeGrowth = (): void => {
    if (grows) write(CLOSED_KEY, [...(read<string[]>(CLOSED_KEY) ?? []).filter((x) => x !== grows.entryId), grows.entryId].slice(-60));
    keepGrows(null);
  };
  return { todos, grows, find, addTodo, closeTodos: () => keepTodos(null), addGrowth, undoGrowth, closeGrowth };
};

const Head: React.FC<{ label: string; onClose: () => void }> = ({ label, onClose }) => (
  <div style={{ display: "flex", alignItems: "center", marginBottom: 2 }}>
    <span style={{ ...cardLabelStyle, marginBottom: 0, color: ACCENT }}>{label}</span>
    <button type="button" aria-label={`${label}を閉じる`} onClick={onClose} style={{ marginLeft: "auto", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.78rem", padding: "4px 0 4px 12px" }}>
      閉じる
    </button>
  </div>
);
const row = (first: boolean): React.CSSProperties => ({ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: first ? "none" : `1px solid ${LINE}` });
const button: React.CSSProperties = { ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "6px 15px", fontSize: "0.8rem", flexShrink: 0 };
const link: React.CSSProperties = { background: "transparent", border: "none", color: TEXT_SUB, fontSize: "0.78rem", padding: "6px 4px", flexShrink: 0 };

/** 日記の下の1枠。成長と ToDo の両方がある日も、枠は1つで、間に線を1本だけ */
export const DiarySuggest: React.FC<{ suggest: ReturnType<typeof useDiarySuggest>; date: string; today: string }> = ({ suggest, date, today }) => {
  const store = useLifeStore();
  const members = useLive(familyMembersQ).data;
  const logs = useLive(growthLogsQ).data ?? NO_LOGS;
  const people = useMemo(() => toPeople(members ?? []), [members]);
  const [editing, setEditing] = useState<string | null>(null);
  const entries = useLiveOr(diaryQ, NO_ENTRIES);
  const shots = useMemo(() => diaryPhotosOf(entries, date), [entries, date]);
  /** 話ごとの、一緒に残す写真 */
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const todos = suggest.todos?.date === date ? suggest.todos.items : [];
  // 出したあとに「年表に残す」などで入れた話も、もう出さない
  const grows = (suggest.grows?.date === date ? suggest.grows.items : []).filter((c) => people.some((p) => p.id === c.childId) && (c.logId ? true : !alreadyKept(c, date, logs)));
  const log = logs.find((g) => g.id === editing);
  useBackClose(log !== undefined, () => setEditing(null));
  if (todos.length === 0 && grows.length === 0) return null;
  return (
    <div style={{ ...glass, borderRadius: 16, padding: "10px 14px 8px", marginBottom: 18, overflowWrap: "anywhere" }}>
      {grows.length > 0 && (
        <section aria-label="成長に残す候補">
          <Head label="子どもの成長に残す？" onClose={suggest.closeGrowth} />
          {grows.map((c, i) => {
            const kept = logs.find((g) => g.id === c.logId);
            const child = people.find((p) => p.id === (kept?.childId ?? c.childId));
            const [title, ...rest] = (kept?.content ?? [c.title, c.detail].filter(Boolean).join("\n")).split("\n");
            const key = `${c.childId}-${c.title}`;
            const mine = picked[key] ?? [];
            return (
              <div key={key} style={{ ...row(i === 0), ...(c.logId || shots.length > 0 ? { display: "block" } : null) }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: "0.9rem", lineHeight: 1.5, color: TEXT_MAIN }}>
                  <span style={{ color: child?.color, fontWeight: 600, marginRight: 8 }}>{child?.name}</span>
                  {title}
                  {rest.length > 0 && <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_MUTED }}>{rest.join(" ")}</span>}
                </span>
                {c.logId ? (
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    <span style={{ fontSize: "0.78rem", color: ACCENT, marginRight: 10 }}>✓ 残した</span>
                    <button type="button" onClick={() => setEditing(c.logId ?? null)} style={link}>
                      直す
                    </button>
                    <button type="button" onClick={() => suggest.undoGrowth(c)} style={link}>
                      取り消す
                    </button>
                  </span>
                ) : shots.length > 0 ? (
                  <span style={{ display: "flex", alignItems: "flex-end", gap: 12, marginTop: 8 }}>
                    <span role="group" aria-label="一緒に残す写真" style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 6 }}>押した写真も一緒に残す</span>
                      <DiaryPick photos={shots} size={48} on={(r) => mine.includes(r)} onTap={(r) => setPicked((cur) => ({ ...cur, [key]: mine.includes(r) ? mine.filter((x) => x !== r) : [...mine, r] }))} />
                    </span>
                    <button type="button" disabled={c.busy} onClick={() => suggest.addGrowth(c, date, mine)} style={{ ...button, marginBottom: 8 }}>
                      {c.busy ? "残している…" : "残す"}
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => suggest.addGrowth(c, date)} style={button}>
                    残す
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
      {todos.length > 0 && (
        <section aria-label="ToDoの候補" style={grows.length > 0 ? { borderTop: `1px solid ${LINE}`, marginTop: 6, paddingTop: 8 } : undefined}>
          <Head label="日記から「ToDo」候補" onClose={suggest.closeTodos} />
          {todos.map((c, i) => (
            <div key={c.title} style={row(i === 0)}>
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.9rem", color: TEXT_MAIN }}>
                {c.title}
                {c.due && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginLeft: 6 }}>{dueLabel(c.due, today)}</span>}
              </span>
              <button type="button" onClick={() => suggest.addTodo(c)} style={button}>
                足す
              </button>
            </div>
          ))}
        </section>
      )}
      {log && (
        // 書いている間の横の動きで、日記の日付が変わらないように
        <div onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
          <EntryEditor
            key={log.id}
            draft={{ kind: "growth", item: log }}
            people={people}
            children={people.filter((p) => p.role === "child")}
            saving={false}
            onSave={(v) => {
              if (v.kind !== "growth") return;
              void saveLogWithPhotos(store, { ...log, childId: v.childId, date: v.date, content: v.content, tags: v.tags, photos: v.photos }, false).then(
                () => setEditing(null),
                (e: unknown) => {
                  console.error(e);
                  window.alert("保存できなかった。電波のいい所でもう一度やってみて");
                },
              );
            }}
            onClose={() => setEditing(null)}
          />
        </div>
      )}
    </div>
  );
};
