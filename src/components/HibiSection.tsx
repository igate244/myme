// src/components/HibiSection.tsx — 日々（日記＋からだ）。2026-12-20 追加
//
//   * 「10年日記の写真を取り込む」で過去の写真（2025_12_6-1.jpg の形）を日付の日記につける（hibi/PastPhotoImport）
//
// 毎日の日記を10年日記から引っ越せるようにした場所。からだ（睡眠・歩数）もこの日の分を一緒に出す。
//   * 上で日付を動かす（押すとカレンダー）。その日の日記 → その日のからだ → 同じ日の過去の日記（10年日記の「10年」）
//   * 右下の「＋」で今日の日記を書く。写真は Google ドライブの「MYME 日記写真」に置く
//   * 下の「10年日記から取り込む」で書き出しファイルを読み込む（何度でも。二重にはならない）
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { parseTenNikki, sameDay, tagCounts } from "../domain/diary";
import type { BodyDay } from "../domain/body";
import type { DiaryEntry, TodoItem } from "../domain/models";
import { cacheRating, fetchBodyDays, fetchRatings, loadCachedBodyDays, loadCachedRatings, saveRating, type RatingMap } from "../infrastructure/bodyRemote";
import { RATING_LABELS } from "../domain/body";
import { useBackClose } from "../hooks/useBackClose";
import { onHibiJump, takeHibiDate, takeNewIntent, type OpenFn } from "../navigation";
import { addDays, dueLabel } from "../domain/todos";
import { newId } from "../utils/id";
import ToTimelineSheet from "./hibi/ToTimelineSheet";
import { todoCandidates, type TodoCandidate } from "../domain/aiDiary";
import { askGemini } from "../infrastructure/gemini";
import { useGeminiKey } from "./ai/useGeminiKey";
import InputLine from "./hibi/InputLine";
import { indexEntries } from "../domain/diaryIndex";
import { finishedByDate } from "../domain/readingLog";
import type { DailyInputs } from "../domain/dailyInput";
import type { CollectionItem } from "../domain/selfQA";
import { todayString } from "./strategy/common";
import { mergeIntoDay } from "../domain/diary";
import { useToday } from "../hooks/useToday";
import PeopleText from "./people/PeopleText";
import PhotoViewer from "./hibi/PhotoViewer";
import { isVideo } from "../domain/photos";
import { isPending, resolveRef } from "./hibi/uploadQueue";
import { personLine } from "../domain/people";
import { openPerson, usePeople } from "./people/usePeople";
import { useDiary } from "./hibi/useDiary";
import DiaryEditor from "./hibi/DiaryEditor";
import DiaryPhoto from "./hibi/DiaryPhoto";
import CalendarSheet from "./hibi/CalendarSheet";
import SearchSheet from "./hibi/SearchSheet";
import PastPhotoImport from "./hibi/PastPhotoImport";
import { backfillThumbs } from "./hibi/photoThumbs";
import { processQueue, queueCounts, subscribeQueue } from "./hibi/uploadQueue";
import { driveService } from "../infrastructure/GoogleDriveService";
import { useLifeStore } from "../domain/LifeStoreContext";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardLabelStyle,
  secondaryButtonStyle,
  errorTextStyle,
  SURFACE,
  LINE,
  LINE_2,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  DANGER_COLOR,
  NAV_HEIGHT,
  SECTION_COLORS,
} from "./uiStyles";

const WEEK = "日月火水木金土";
const wd = (date: string): string => WEEK[new Date(`${date}T00:00:00`).getDay()];
const hm = (min: number): string => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word", whiteSpace: "pre-wrap" };

type Editing = { entry: DiaryEntry | null; date: string } | null;

/** ダブルタップのときだけ呼ぶ（1回押しはスクロールやスワイプの途中でも起きるので開かない）。2026-12-20 本人の指定 */
const lastTap = { id: "", at: 0 };
/** 日記の枠のどこをダブルタップしても開く。写真などのボタンを押したときは数えない */
const onDoubleTap = (id: string, run: () => void) => (ev: React.MouseEvent): void => {
  if ((ev.target as HTMLElement).closest("button")) return;
  const now = Date.now();
  if (lastTap.id === id && now - lastTap.at < 450) {
    lastTap.id = "";
    run();
    return;
  }
  lastTap.id = id;
  lastTap.at = now;
};

/** 写真を押したとき：その日記の写真（動画と、まだ上がっていないものは除く）の中の何枚目か */
export type OpenPhotos = (refs: string[], index: number) => void;
const viewable = (e: DiaryEntry): string[] => (e.photos ?? []).filter((p) => !isVideo(resolveRef(p)) && !isPending(resolveRef(p)));

const EntryBody: React.FC<{ e: DiaryEntry; onPhoto: OpenPhotos; big?: boolean }> = ({ e, onPhoto, big }) => (
  <div>
    <div style={{ color: TEXT_MAIN }}>
      {e.text ? (
        <span style={{ display: "block", fontSize: big ? "1rem" : "0.93rem", lineHeight: 1.85, ...wrap }}>
          <PeopleText text={e.text} entryId={e.id} />
        </span>
      ) : (
        <span style={{ color: TEXT_MUTED, fontSize: "0.85rem" }}>（文章なし）</span>
      )}
    </div>
    {e.photos && e.photos.length > 0 && (
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
        {e.photos.map((p) => (
          <DiaryPhoto
            key={p}
            fileId={p}
            size={big ? 110 : 84}
            onTap={viewable(e).includes(p) ? () => onPhoto(viewable(e), viewable(e).indexOf(p)) : undefined}
          />
        ))}
      </div>
    )}
    {(e.tags.length > 0 || e.place) && (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10, fontSize: "0.72rem", color: TEXT_MUTED }}>
        {e.tags.map((t) => (
          <span key={t} style={{ border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "0 8px" }}>#{t}</span>
        ))}
        {e.place && <span>📍 {e.place}{e.temp !== undefined ? `  ${e.temp}℃` : ""}</span>}
      </div>
    )}
  </div>
);

const HibiSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const diary = useDiary();
  const people = usePeople();
  const [date, setDate] = useState(() => takeHibiDate() ?? todayString());
  // 日をまたいだら・しばらく裏に置いてから戻ってきたら、今日の日付に戻す（朝に開くと昨日のままだった：2026-12-21）
  const editingRef = useRef(false);
  const today = useToday((now, awayMs) => {
    if (!editingRef.current && awayMs > 10 * 60_000) setDate(now);
  });
  useEffect(() => onHibiJump((d) => setDate(d)), []);
  const lastToday = useRef(today);
  useEffect(() => {
    if (lastToday.current === today) return;
    const before = lastToday.current;
    lastToday.current = today;
    setDate((cur) => (cur === before ? today : cur));
  }, [today]);
  // 長押しメニューの「話して日記」「日記を書く」から来たら、今日の日記を開く（話して日記はすぐ録音、声は末尾に足す）。
  // 今日の日記がもうあればそれを開く。日記を読み終わるまで待つ（待たずに開くと空の新しい日記になってしまう：2026-12-20 の不具合）
  const [autoVoice, setAutoVoice] = useState(() => takeNewIntent("voice"));
  const [pendingOpen, setPendingOpen] = useState(() => takeNewIntent("diary") || autoVoice);
  const [editing, setEditing] = useState<Editing>(null);
  editingRef.current = editing !== null;
  const [calendar, setCalendar] = useState(false);
  const [searching, setSearching] = useState(false);
  const [photo, setPhoto] = useState<{ refs: string[]; index: number } | null>(null);
  const [body, setBody] = useState<BodyDay[]>(loadCachedBodyDays);
  const [ratings, setRatings] = useState<RatingMap>(loadCachedRatings);
  const [importing, setImporting] = useState<string | null>(null);
  const [photoImport, setPhotoImport] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const [slide, setSlide] = useState<0 | 1 | -1>(0);
  useBackClose(editing !== null, () => setEditing(null));
  useEffect(() => {
    if (!pendingOpen || !diary.loaded) return;
    setPendingOpen(false);
    const d = todayString();
    const mine = diary.entries.filter((e) => e.date === d).sort((a, b) => a.createdAt - b.createdAt);
    setDate(d);
    setEditing({ entry: mine[0] ?? null, date: d });
  }, [pendingOpen, diary.loaded, diary.entries]);
  useBackClose(calendar, () => setCalendar(false));
  useBackClose(searching, () => setSearching(false));
  useBackClose(photo !== null, () => setPhoto(null));
  useBackClose(photoImport, () => setPhotoImport(false));

  // ドライブにつながっている間に、前の写真の小さい版をクラウドへ（次から連携が切れていても一覧に出る）
  const store = useLifeStore();
  useEffect(() => {
    if (!diary.loaded) return;
    const run = (): void => void backfillThumbs(store, diary.entries);
    run();
    return driveService.subscribe(run);
  }, [store, diary.loaded, diary.entries]);

  // 写真・動画のアップ待ち（uploadQueue）。ドライブにつながっていれば、写真はすぐ・動画は Wi-Fi のときに裏で上げる
  const [waiting, setWaiting] = useState({ photos: 0, videos: 0 });
  const [pushing, setPushing] = useState(false);
  const reloadRef = useRef(diary.reload);
  reloadRef.current = diary.reload;
  useEffect(() => {
    let alive = true;
    let last = -1;
    const refresh = (): void => {
      void queueCounts().then((c) => {
        if (!alive) return;
        setWaiting(c);
        const n = c.photos + c.videos;
        if (last !== -1 && n < last) void reloadRef.current(); // 上がった分を日記に出す
        last = n;
      });
    };
    const kick = (): void => void processQueue(store);
    refresh();
    kick();
    const offQ = subscribeQueue(refresh);
    const offD = driveService.subscribe(kick);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    window.addEventListener("online", kick);
    conn?.addEventListener?.("change", kick);
    return () => {
      alive = false;
      offQ();
      offD();
      window.removeEventListener("online", kick);
      conn?.removeEventListener?.("change", kick);
    };
  }, [store]);

  // 日記から「やること」候補（Gemini）。保存した日記に、これからやることが書いてあれば出す。端末に控えて、足すか閉じるまで残す
  const { key: geminiKey } = useGeminiKey();
  // 日記から年表へ（AIが候補を出す → 選ぶ → 直す → 登録）
  const [toTimeline, setToTimeline] = useState<DiaryEntry | null>(null);
  useEffect(() => setToTimeline(null), [date]);
  const timelineLink = (e: DiaryEntry): React.ReactNode =>
    geminiKey && e.text.trim() ? (
      <button
        type="button"
        onClick={(ev) => {
          ev.stopPropagation();
          setToTimeline(e);
        }}
        style={{ display: "block", marginLeft: "auto", marginTop: 8, background: "transparent", border: "none", color: ACCENT, fontSize: "0.76rem", padding: "2px 0" }}
      >
        年表に残す ›
      </button>
    ) : null;

  // その日のインプット（本・曲・映画・言葉）。好きなもの一覧と照らして ★ を付ける
  const [inputs, setInputs] = useState<DailyInputs>({});
  const [collection, setCollection] = useState<CollectionItem[]>([]);
  const [reading, setReading] = useState<Record<string, string>>({});
  useEffect(() => {
    store.getDailyInputs().then(setInputs, (e: unknown) => console.error(e));
    store.getReadingLog().then((r) => setReading(finishedByDate(r.books)), (e: unknown) => console.error(e));
    store.getSelfQA().then((q) => setCollection(q.collection), (e: unknown) => console.error(e));
  }, [store]);
  const saveInput = (d: string, text: string | null): void => {
    const before = inputs;
    const next = { ...inputs };
    if (text) next[d] = text;
    else delete next[d];
    setInputs(next);
    store.saveDailyInput(d, text).catch((e: unknown) => {
      console.error(e);
      setInputs(before);
      window.alert("インプットを保存できなかった");
    });
  };

  /**
   * 日記の要約（索引）：保存するたびに、本文か日付が変わっていればその1件だけ作り直して上書き（軽いモデルで0.1円くらい）。
   * 1週間前の日記をあとから書いた・直したときも、要約はその日記の日付で入る（本人とも確認：2026-12-20 夜）。
   * 日付を別の月に動かしたときは、前の月の要約を消す
   */
  const indexOne = (e: DiaryEntry, beforeText: string | undefined, beforeDate: string | undefined): void => {
    const moved = beforeDate !== undefined && beforeDate !== e.date;
    if (!geminiKey || e.text.trim().length < 8 || (e.text === beforeText && !moved)) return;
    void indexEntries((parts, opts) => askGemini(geminiKey, parts, opts), [e])
      .then(async (idx) => {
        if (moved && beforeDate!.slice(0, 7) !== e.date.slice(0, 7)) await store.removeDiaryIndex(e.id, beforeDate!);
        if (Object.keys(idx).length) await store.saveDiaryIndex(idx);
      })
      .catch((err: unknown) => console.error("日記の要約を作れなかった", err));
  };
  const SUGGEST_KEY = "myme.todoSuggest";
  const [suggest, setSuggest] = useState<{ date: string; items: TodoCandidate[] } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(SUGGEST_KEY) ?? "null") as { date: string; items: TodoCandidate[] } | null;
    } catch {
      return null;
    }
  });
  const keepSuggest = (v: { date: string; items: TodoCandidate[] } | null): void => {
    setSuggest(v && v.items.length > 0 ? v : null);
    try {
      if (v && v.items.length > 0) localStorage.setItem(SUGGEST_KEY, JSON.stringify(v));
      else localStorage.removeItem(SUGGEST_KEY);
    } catch {
      /* 控えられなくても出せる */
    }
  };
  const findTodos = (e: DiaryEntry, beforeText: string | undefined): void => {
    if (!geminiKey || !e.text.trim() || e.text === beforeText || e.date < addDays(today, -3)) return;
    void store
      .getTodos()
      .then((todos) => todoCandidates((parts, opts) => askGemini(geminiKey, parts, opts), e, today, todos))
      .then((items) => items.length > 0 && keepSuggest({ date: e.date, items }))
      .catch((err: unknown) => console.error(err));
  };
  const addSuggested = async (c: TodoCandidate): Promise<void> => {
    const todos = await store.getTodos();
    const item: TodoItem = { id: newId(), title: c.title, createdAt: Date.now() };
    if (c.due) item.due = c.due;
    await store.saveTodos([...todos, item]);
    keepSuggest(suggest ? { ...suggest, items: suggest.items.filter((x) => x !== c) } : null);
  };

  /** 「今すぐ上げる」：押した流れでドライブにつないでから、動画も含めて全部上げる */
  const pushNow = (): void => {
    setPushing(true);
    (driveService.isSignedIn ? Promise.resolve() : driveService.signIn())
      .then(() => processQueue(store, { force: true }))
      .then(() => diary.reload())
      .catch((e: unknown) => console.error(e))
      .finally(() => setPushing(false));
  };

  useEffect(() => {
    if (!user) return;
    fetchBodyDays(user.uid).then(setBody, (e: unknown) => console.error(e));
    fetchRatings(user.uid).then(setRatings, (e: unknown) => console.error(e));
  }, [user]);

  /** その日の調子（3段階）。からだと同じ記録（bodyRatings）。押した段階をもう一度押すと消える */
  const changeRating = (value: number | null): void => {
    if (!user) return;
    const before = ratings;
    setRatings(cacheRating(ratings, date, value));
    saveRating(user.uid, date, value).catch((e: unknown) => {
      console.error(e);
      setRatings(cacheRating(before, date, before[date] ?? null));
    });
  };

  const todays = useMemo(() => diary.entries.filter((e) => e.date === date).sort((a, b) => a.createdAt - b.createdAt), [diary.entries, date]);
  const past = useMemo(() => sameDay(diary.entries, date).filter((e) => e.date !== date), [diary.entries, date]);
  const written = useMemo(() => new Set(diary.entries.map((e) => e.date)), [diary.entries]);
  const allTags = useMemo(() => tagCounts(diary.entries).map((t) => t.tag), [diary.entries]);
  const bd = body.find((b) => b.date === date);
  const first = diary.entries.length > 0 ? diary.entries[diary.entries.length - 1].date.slice(0, 4) : null;
  const d = new Date(`${date}T00:00:00`);

  const runImport = async (file: File): Promise<void> => {
    try {
      const list = parseTenNikki(await file.text());
      if (list.length === 0) {
        window.alert("このファイルからは日記が読み取れなかった。10年日記の書き出し（テキスト）を選んでね");
        return;
      }
      const span = `${list[list.length - 1].date.replaceAll("-", "/")}〜${list[0].date.replaceAll("-", "/")}`;
      if (!window.confirm(`${list.length}件の日記（${span}）を取り込む？\n同じ日記は二重にならない。MYMEで直した日記はそのまま残すよ。`)) return;
      setImporting("取り込み中…");
      const r = await diary.importAll(list);
      setImporting(`取り込んだ：新しく ${r.added}件・書きかえ ${r.updated}件・MYMEで直したので残した ${r.kept}件`);
    } catch (e) {
      console.error(e);
      setImporting("取り込みに失敗しました。電波のあるところで、もう一度試してね");
    }
  };

  /** 左右にスワイプで前の日・次の日（左へ払うと次の日、右へ払うと前の日） */
  const move = (days: number): void => {
    setSlide(days > 0 ? 1 : -1);
    setDate((cur) => addDays(cur, days));
  };
  const onTouchStart = (e: React.TouchEvent): void => {
    const t = e.touches[0];
    touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
  };
  const onTouchEnd = (e: React.TouchEvent): void => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - start.t < 800) move(dx < 0 ? 1 : -1);
  };

  const nav: React.CSSProperties = { background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.4rem", padding: "4px 14px" };

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <h1 style={pageTitleStyle}>日記</h1>
            {diary.entries.length > 0 && (
              <span style={{ fontSize: "0.75rem", color: TEXT_MUTED, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {diary.entries.length.toLocaleString()}件{first ? `・${first}年から` : ""}
              </span>
            )}
            <button type="button" onClick={() => openPerson({ kind: "list" })} style={{ ...secondaryButtonStyle, marginLeft: "auto", padding: "6px 10px", fontSize: "0.8rem", flexShrink: 0 }}>
              人
            </button>
            <button type="button" onClick={() => onOpen("photos")} style={{ ...secondaryButtonStyle, padding: "6px 10px", fontSize: "0.8rem", flexShrink: 0 }}>
              写真
            </button>
            <button type="button" onClick={() => onOpen("stats")} style={{ ...secondaryButtonStyle, padding: "6px 10px", fontSize: "0.8rem", flexShrink: 0 }}>
              分析
            </button>
            <button type="button" onClick={() => setSearching(true)} style={{ ...secondaryButtonStyle, padding: "6px 10px", fontSize: "0.8rem", flexShrink: 0 }}>
              検索
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <button type="button" onClick={() => move(-1)} style={nav} aria-label="前の日">‹</button>
            <button type="button" onClick={() => setCalendar(true)} style={{ flex: 1, background: "transparent", border: "none", color: TEXT_MAIN, padding: "4px 0" }}>
              <span style={{ fontSize: "1.25rem", fontWeight: 800 }}>{d.getMonth() + 1}月{d.getDate()}日</span>
              <span style={{ fontSize: "0.85rem", color: wd(date) === "日" ? DANGER_COLOR : TEXT_SUB, marginLeft: 6 }}>（{wd(date)}）</span>
              {date.slice(0, 4) !== today.slice(0, 4) && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, marginLeft: 6 }}>{date.slice(0, 4)}年</span>}
            </button>
            <button type="button" onClick={() => move(1)} style={nav} aria-label="次の日">›</button>
            {/* いつも出しておく「今日」ボタン。今日以外を見ているときは目立たせる */}
            <button
              type="button"
              onClick={() => {
                setSlide(0);
                setDate(today);
              }}
              disabled={date === today}
              style={{ flexShrink: 0, marginLeft: 4, borderRadius: 999, padding: "5px 12px", fontSize: "0.8rem", fontWeight: 700, border: `1px solid ${date === today ? LINE : ACCENT}`, background: date === today ? "transparent" : ACCENT, color: date === today ? TEXT_MUTED : "#1a160f" }}
            >
              今日
            </button>
          </div>
        </div>
      </div>

      <div style={{ ...scrollAreaStyle, minHeight: "70dvh", touchAction: "pan-y" }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div
          key={date}
          style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 90, minWidth: 0, animation: slide === 0 ? undefined : `${slide > 0 ? "hibiFromRight" : "hibiFromLeft"} 0.22s ease-out` }}
        >
          {diary.error && <p style={errorTextStyle}>{diary.error}</p>}

          {waiting.photos + waiting.videos > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1px solid ${LINE}`, borderRadius: 12, padding: "8px 10px", marginBottom: 12, fontSize: "0.8rem", color: TEXT_SUB }}>
              <span style={{ flex: 1 }}>
                アップ待ち：{[waiting.photos ? `写真${waiting.photos}` : "", waiting.videos ? `動画${waiting.videos}` : ""].filter(Boolean).join("・")}
                {waiting.videos > 0 && <span style={{ color: TEXT_MUTED }}>（動画はWi-Fiのときに上げる）</span>}
              </span>
              <button type="button" onClick={pushNow} disabled={pushing} style={{ ...secondaryButtonStyle, padding: "5px 10px", fontSize: "0.78rem", flexShrink: 0 }}>
                {pushing ? "上げ中…" : "今すぐ上げる"}
              </button>
            </div>
          )}

          {!diary.loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : todays.length > 0 ? (
            todays.map((e) => (
              <section key={e.id} onClick={onDoubleTap(e.id, () => setEditing({ entry: e, date: e.date }))} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 16, padding: "16px 16px 14px", marginBottom: 12 }}>
                <EntryBody e={e} big onPhoto={(refs, index) => setPhoto({ refs, index })} />
                {timelineLink(e)}
              </section>
            ))
          ) : (
            <button
              type="button"
              onClick={() => setEditing({ entry: null, date })}
              style={{ width: "100%", padding: "28px 16px", marginBottom: 12, borderRadius: 16, border: `1px dashed ${LINE_2}`, background: "transparent", color: TEXT_SUB, fontSize: "0.95rem" }}
            >
              ✎ {date === today ? "今日の日記を書く" : "この日の日記を書く"}
            </button>
          )}

          {/* からだ（押すとくわしく）と、その日の調子（3段階）を1行に */}
          {(date <= today || (bd && (bd.sleepMin !== null || bd.steps !== null))) && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, border: `1px solid ${LINE}`, borderRadius: 14, padding: "6px 6px 6px 12px", marginBottom: 18 }}>
              <button
                type="button"
                onClick={() => onOpen("body")}
                style={{ flex: 1, minWidth: 0, textAlign: "left", display: "flex", gap: 10, alignItems: "center", background: "transparent", border: "none", padding: "6px 0", color: TEXT_MAIN, overflow: "hidden", whiteSpace: "nowrap" }}
              >
                <span style={{ ...cardLabelStyle, marginBottom: 0, color: SECTION_COLORS.body, flexShrink: 0 }}>からだ</span>
                {bd?.sleepMin != null && (
                  <span style={{ fontSize: "0.85rem", flexShrink: 0 }}>
                    <span style={{ color: TEXT_MUTED, fontSize: "0.72rem" }}>睡眠 </span>
                    {hm(bd.sleepMin)}
                  </span>
                )}
                {bd?.steps != null && (
                  <span style={{ fontSize: "0.85rem", overflow: "hidden", textOverflow: "ellipsis" }}>
                    <span style={{ color: TEXT_MUTED, fontSize: "0.72rem" }}>歩数 </span>
                    {bd.steps.toLocaleString()}
                  </span>
                )}
                <span style={{ color: TEXT_MUTED, flexShrink: 0 }}>›</span>
              </button>
              {date <= today &&
                [1, 2, 3].map((n) => {
                  const on = ratings[date] === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      aria-label={`調子：${RATING_LABELS[n]}`}
                      onClick={() => changeRating(on ? null : n)}
                      style={{ flexShrink: 0, padding: "7px 9px", borderRadius: 9, border: `1px solid ${on ? ACCENT : LINE_2}`, background: on ? ACCENT : "transparent", color: on ? "#14130f" : TEXT_SUB, fontSize: "0.78rem", fontWeight: 600 }}
                    >
                      {RATING_LABELS[n]}
                    </button>
                  );
                })}
            </div>
          )}

          {/* その日が誕生日の人（人間図鑑から取り込んだ人） */}
          {people.book.people
            .filter((p) => p.birthDate && !p.deathDate && p.birthDate.slice(5) === date.slice(5))
            .map((p) => (
              <button
                key={`bd-${p.id}`}
                type="button"
                onClick={() => openPerson({ kind: "person", id: p.id })}
                style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "6px 2px", color: TEXT_SUB, fontSize: "0.84rem" }}
              >
                🎂 {p.name}の誕生日（{Number(date.slice(0, 4)) - Number(p.birthDate!.slice(0, 4))}歳）<span style={{ color: TEXT_MUTED, fontSize: "0.74rem" }}>　{personLine(p)}</span>
              </button>
            ))}
          {date <= today && <InputLine value={inputs[date]} collection={collection} finished={reading[date]} onSave={(text) => saveInput(date, text)} />}

          {suggest && suggest.date === date && (
            <div style={{ border: `1px solid ${ACCENT}55`, borderRadius: 14, padding: "10px 12px", marginBottom: 18 }}>
              <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
                <span style={{ ...cardLabelStyle, marginBottom: 0, color: ACCENT }}>日記から「ToDo」候補</span>
                <button type="button" onClick={() => keepSuggest(null)} style={{ marginLeft: "auto", background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.78rem" }}>
                  閉じる
                </button>
              </div>
              {suggest.items.map((c) => (
                <div key={c.title} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: `1px solid ${LINE}` }}>
                  <span style={{ flex: 1, fontSize: "0.9rem", color: TEXT_MAIN }}>
                    {c.title}
                    {c.due && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginLeft: 6 }}>{dueLabel(c.due, today)}</span>}
                  </span>
                  <button type="button" onClick={() => void addSuggested(c)} style={{ ...secondaryButtonStyle, padding: "4px 12px", fontSize: "0.8rem" }}>
                    足す
                  </button>
                </div>
              ))}
            </div>
          )}

          {past.length > 0 && (
            <section>
              <span style={{ ...cardLabelStyle, fontSize: "0.78rem" }}>この日の過去</span>
              {past.map((e) => {
                const ago = Number(date.slice(0, 4)) - Number(e.date.slice(0, 4));
                return (
                  <div key={e.id} onClick={onDoubleTap(e.id, () => setEditing({ entry: e, date: e.date }))} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px 14px", marginBottom: 12 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "baseline", paddingBottom: 8, marginBottom: 10, borderBottom: `1px solid ${LINE}` }}>
                      <span style={{ fontWeight: 800, fontSize: "1.05rem", color: TEXT_MAIN }}>{e.date.slice(0, 4)}年</span>
                      <span style={{ fontSize: "0.75rem", color: wd(e.date) === "日" ? DANGER_COLOR : TEXT_MUTED }}>{wd(e.date)}曜日</span>
                      <span style={{ fontSize: "0.72rem", color: ACCENT }}>{ago > 0 ? `${ago}年前` : `${-ago}年後`}</span>
                    </div>
                    <EntryBody e={e} onPhoto={(refs, index) => setPhoto({ refs, index })} />
                    {timelineLink(e)}
                  </div>
                );
              })}
            </section>
          )}

          <div style={{ marginTop: 32, paddingTop: 16, borderTop: `1px solid ${LINE}`, display: "flex", flexDirection: "column", gap: 8 }}>
            <button type="button" onClick={() => onOpen("body")} style={{ ...secondaryButtonStyle, width: "100%" }}>
              からだをくわしく見る
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} style={{ ...secondaryButtonStyle, width: "100%" }}>
              10年日記から取り込む
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,text/plain"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void runImport(f);
              }}
            />
            {importing && <p style={{ margin: 0, fontSize: "0.82rem", color: TEXT_SUB, textAlign: "center" }}>{importing}</p>}
            <button type="button" onClick={() => setPhotoImport(true)} style={{ ...secondaryButtonStyle, width: "100%" }}>
              10年日記の写真を取り込む
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label="日記を書く"
        className="hide-on-kb"
        onClick={() => setEditing({ entry: todays[0] ?? null, date })}
        style={{
          position: "fixed",
          right: 18,
          bottom: `calc(${NAV_HEIGHT + 18}px + env(safe-area-inset-bottom))`,
          width: 58,
          height: 58,
          borderRadius: 999,
          border: "none",
          background: ACCENT,
          color: "#1a160f",
          fontSize: "1.4rem",
          boxShadow: "0 6px 18px rgba(0,0,0,0.5)",
          zIndex: 150,
        }}
      >
        ✎
      </button>

      {toTimeline && <ToTimelineSheet entry={toTimeline} geminiKey={geminiKey} onClose={() => setToTimeline(null)} />}

      {editing && (
        <DiaryEditor
          entry={editing.entry}
          date={editing.date}
          allTags={allTags}
          onSave={async (e0, prev) => {
            const before = editing.entry?.text;
            const beforeDate = editing.entry?.date;
            // 同じ日に日記が2つできないように：新しく書いた日記・日付を動かした日記は、その日にもうある日記に足す（2026-12-21）
            const moved = Boolean(editing.entry && prev && prev !== e0.date);
            const target = !editing.entry || moved ? diary.entries.filter((x) => x.date === e0.date && x.id !== e0.id).sort((a, b) => a.createdAt - b.createdAt)[0] : undefined;
            const e = target ? mergeIntoDay(e0, target) : e0;
            await diary.save(e, target ? undefined : prev);
            if (target && moved && editing.entry) {
              await diary.remove(editing.entry);
              void store.removeDiaryIndex(editing.entry.id, editing.entry.date).catch(() => undefined);
            }
            findTodos(e, before);
            indexOne(e, before, beforeDate);
            setSlide(0);
            setDate(e.date);
            void processQueue(store).then(() => diary.reload());
          }}
          onDelete={editing.entry ? () => diary.remove(editing.entry!) : undefined}
          autoVoice={autoVoice}
          onClose={() => {
            setEditing(null);
            setAutoVoice(false);
          }}
        />
      )}
      {calendar && (
        <CalendarSheet
          date={date}
          today={today}
          written={written}
          onPick={(p) => {
            setSlide(0);
            setDate(p);
            setCalendar(false);
          }}
          onClose={() => setCalendar(false)}
        />
      )}
      {searching && (
        <SearchSheet
          entries={diary.entries}
          onPick={(e) => {
            setSlide(0);
            setDate(e.date);
            setSearching(false);
          }}
          onClose={() => setSearching(false)}
        />
      )}
      {photoImport && (
        <PastPhotoImport entries={diary.entries} attach={diary.attachPhotos} onFinished={() => void diary.reload()} onClose={() => setPhotoImport(false)} />
      )}
      {photo && <PhotoViewer refs={photo.refs} start={photo.index} onClose={() => setPhoto(null)} />}
    </div>
  );
};

export default HibiSection;
