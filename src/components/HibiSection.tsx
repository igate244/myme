// src/components/HibiSection.tsx — 日々（日記＋からだ）。2026-12-20 追加
//
//   * 「10年日記の写真を取り込む」で過去の写真（2025_12_6-1.jpg の形）を日付の日記につける（hibi/PastPhotoImport）
//
// 毎日の日記を10年日記から引っ越せるようにした場所。体調と一日は、日記のカードの中で押す。
//   * 上で日付を動かす（押すとカレンダー）。その日の日記 → その日のからだ → 同じ日の過去の日記（10年日記の「10年」）
//   * 右下の「＋」で今日の日記を書く。写真は Google ドライブの「MYME 日記写真」に置く
//   * 下の「10年日記から取り込む」で書き出しファイルを読み込む（何度でも。二重にはならない）
import React, { useEffect, useMemo, useRef, useState } from "react";
import { mergeIntoDay, parseTenNikki, sameDay, tagCounts } from "../domain/diary";
import { readDraft } from "../domain/diaryDraft";
import type { DiaryEntry } from "../domain/models";
import { useBackClose } from "../hooks/useBackClose";
import { onHibiJump, setBodyStart, takeFromHome, takeHibiDate, takeNewIntent, type OpenFn } from "../navigation";
import { addDays } from "../domain/todos";
import ToTimelineSheet from "./hibi/ToTimelineSheet";
import Fab, { VoiceFab } from "./Fab";
import { askGemini } from "../infrastructure/gemini";
import { useGeminiKey } from "./ai/useGeminiKey";
import { indexEntries } from "../domain/diaryIndex";
import { finishedByDate } from "../domain/readingLog";
import { getTodayString } from "../utils/dateUtils";
import { useRatings } from "../hooks/useBodyDays";
import { useToday } from "../hooks/useToday";
import PhotoViewer from "./hibi/PhotoViewer";
import { birthdayOf, personLine } from "../domain/people";
import { nextOccurrence } from "../domain/timeline";
import { openPerson, usePeople } from "./people/usePeople";
import { readingLogQ } from "../store/queries";
import { useLive } from "../store/useLive";
import LoadError from "./LoadError";
import DayMoney from "./money/DayMoney";
import DayRow from "./hibi/DayRow";
import { EntryBody, inSideScroll, onDoubleTap } from "./hibi/EntryBody";
import { TodoSuggest, useTodoSuggest } from "./hibi/TodoSuggest";
import UploadBar from "./hibi/UploadBar";
import DraftNote from "./hibi/DraftNote";
import UnlinkedPhotos from "./hibi/UnlinkedPhotos";
import { ignorePhotos } from "./hibi/photoIgnore";
import { useDiary } from "./hibi/useDiary";
import DiaryEditor from "./hibi/DiaryEditor";
import CalendarSheet from "./hibi/CalendarSheet";
import SearchButton from "./search/SearchButton";
import PastPhotoImport from "./hibi/PastPhotoImport";
import { processQueue, uploadNow } from "./hibi/uploadQueue";
import { useLifeStore } from "../domain/LifeStoreContext";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardLabelStyle,
  secondaryButtonStyle,
  glass, lit, LIT_TEXT, NUM,
  LINE,
  LINE_2,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  DANGER_COLOR,
} from "./uiStyles";

const WEEK = "日月火水木金土";
const wd = (date: string): string => WEEK[new Date(`${date}T00:00:00`).getDay()];
type Editing = { entry: DiaryEntry | null; date: string } | null;

/** 今日の日記（いくつかあれば最初に書いたもの） */
const firstOf = (entries: DiaryEntry[], date: string): DiaryEntry | undefined =>
  entries.filter((e) => e.date === date).sort((a, b) => a.createdAt - b.createdAt)[0];


const HibiSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const store = useLifeStore();
  const diary = useDiary();
  const people = usePeople();
  const [date, setDate] = useState(() => takeHibiDate() ?? getTodayString());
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
  // 右下の＋も、読み終わる前に押されたら待つ（新しい日記として開くと、前の書きかけの写真が見えないまま保存できてしまう：2026-12-26）。
  // 今日の日記がもうあればそれを開く。日記を読み終わるまで待つ（待たずに開くと空の新しい日記になってしまう：2026-12-20 の不具合）
  const [autoVoice, setAutoVoice] = useState(() => takeNewIntent("voice"));
  // ホームの「写真」から来たら、選ぶ画面から始める
  const [autoPhoto, setAutoPhoto] = useState(() => takeNewIntent("photo"));
  const [pendingOpen, setPendingOpen] = useState<string | null>(() => (takeNewIntent("diary") || autoVoice || autoPhoto ? getTodayString() : null));
  // ホームの日記の欄から来て、書かずに閉じたらホームへ戻る（保存したら、その日の日記を見せる）
  const [cameFromHome] = useState(takeFromHome);
  const homeAfter = useRef(cameFromHome);
  const [editing, setEditing] = useState<Editing>(null);
  editingRef.current = editing !== null;
  // 下書きは書く画面が閉じるときに控えられるので、閉じたあとに見る
  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => {
    if (!editing) setHasDraft(readDraft(null, date) !== null);
  }, [editing, date]);
  const [calendar, setCalendar] = useState(false);
  const [photo, setPhoto] = useState<{ refs: string[]; index: number } | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [photoImport, setPhotoImport] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const [slide, setSlide] = useState<0 | 1 | -1>(0);
  const closeEditor = (): void => {
    setEditing(null);
    setAutoVoice(false);
    setAutoPhoto(false);
    if (!homeAfter.current) return;
    homeAfter.current = false;
    // 書く画面を閉じる「戻る」が済んでから
    setTimeout(() => onOpen("home"), 60);
  };
  useBackClose(editing !== null, closeEditor);
  useEffect(() => {
    if (!pendingOpen || !diary.loaded) return;
    setPendingOpen(null);
    setDate(pendingOpen);
    setEditing({ entry: firstOf(diary.entries, pendingOpen) ?? null, date: pendingOpen });
  }, [pendingOpen, diary.loaded, diary.entries]);
  useBackClose(calendar, () => setCalendar(false));
  useBackClose(photo !== null, () => setPhoto(null));
  useBackClose(photoImport, () => setPhotoImport(false));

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

  const suggest = useTodoSuggest(geminiKey, today);
  const moods = useRatings();

  // 読書記録で読み終えた本（その日だけ1行出す。手で書く「インプット」の欄は 2026-12-26 に外した）
  const books = useLive(readingLogQ).data?.books;
  const reading = useMemo(() => finishedByDate(books ?? []), [books]);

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
  const todays = useMemo(() => diary.entries.filter((e) => e.date === date).sort((a, b) => a.createdAt - b.createdAt), [diary.entries, date]);
  const past = useMemo(() => sameDay(diary.entries, date).filter((e) => e.date !== date), [diary.entries, date]);
  const written = useMemo(() => new Set(diary.entries.map((e) => e.date)), [diary.entries]);
  const allTags = useMemo(() => tagCounts(diary.entries).map((t) => t.tag), [diary.entries]);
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
    touch.current = e.touches.length === 1 && !inSideScroll(e.target) ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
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

  /** 日記に入りそこねた写真を足す（その日の日記がまだ無ければ、写真だけの日記を作る） */
  const addPhotosTo = async (day: string, refs: string[], id?: string): Promise<void> => {
    if (id) await store.editDiaryEntry(id, (cur) => ({ ...cur, photos: [...new Set([...(cur.photos ?? []), ...refs])] }));
    else await diary.attachPhotos(new Map([[day, refs]]));
    void processQueue(store).catch((err: unknown) => console.error(err));
  };

  /** 右下の「＋」と「話す」：見ている日の日記を開く（もうあればその日記）。読み終わる前なら、読み終わってから。話すときは開いてすぐ録音 */
  const write = (voice: boolean): void => {
    setAutoVoice(voice);
    if (diary.loaded) setEditing({ entry: todays[0] ?? null, date });
    else setPendingOpen(date);
  };

  const nav: React.CSSProperties = { background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.4rem", padding: "4px 14px" };

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 style={pageTitleStyle}>{"日記"}</h1>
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
            <SearchButton tab="diary" />
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <button type="button" onClick={() => move(-1)} style={nav} aria-label="前の日">‹</button>
            <button type="button" onClick={() => setCalendar(true)} style={{ flex: 1, background: "transparent", border: "none", color: TEXT_MAIN, padding: "4px 0" }}>
              <span style={{ fontSize: "1.4rem", ...NUM, fontWeight: 400 }}>{d.getMonth() + 1}月{d.getDate()}日</span>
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
              style={{ flexShrink: 0, marginLeft: 4, borderRadius: 999, padding: "6px 13px", fontSize: "0.8rem", fontWeight: 500, border: `1px solid ${date === today ? LINE : "transparent"}`, background: "transparent", ...(date === today ? {} : lit), color: date === today ? TEXT_MUTED : LIT_TEXT }}
            >
              今日
            </button>
          </div>
        </div>
      </div>

      <div style={{ ...scrollAreaStyle, minHeight: "70dvh", touchAction: "pan-y" }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, minWidth: 0 }}>
          {diary.error && <LoadError message={diary.error} onRetry={diary.retry} />}
          <UploadBar entries={diary.entries} loaded={diary.loaded} />
        </div>
        <div
          key={date}
          style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 140, minWidth: 0, animation: slide === 0 ? undefined : `${slide > 0 ? "hibiFromRight" : "hibiFromLeft"} 0.22s ease-out` }}
        >

          {!diary.loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : todays.length > 0 ? (
            todays.map((e) => (
              <section key={e.id} onClick={onDoubleTap(e.id, () => setEditing({ entry: e, date: e.date }))} style={{ ...glass, padding: "17px 16px 15px", marginBottom: 14 }}>
                <EntryBody e={e} big onPhoto={(refs, index) => setPhoto({ refs, index })} />
                <DraftNote entry={e} first={e.id === todays[0]?.id} editing={editing !== null} onOpen={() => setEditing({ entry: e, date: e.date })} onAdd={(refs) => addPhotosTo(e.date, refs, e.id)} />
                {timelineLink(e)}
                {date <= today && e.id === todays[todays.length - 1].id && <DayRow date={date} moods={moods} style={{ marginTop: 16 }} />}
              </section>
            ))
          ) : (
            <div style={{ marginBottom: 12, borderRadius: 16, border: `1px dashed ${LINE_2}` }}>
              <button type="button" onClick={() => setEditing({ entry: null, date })} style={{ width: "100%", padding: "28px 16px", background: "transparent", border: "none", color: TEXT_SUB, fontSize: "0.95rem" }}>
                ✎ {hasDraft ? "書きかけの続きを書く" : date === today ? "今日の日記を書く" : "この日の日記を書く"}
              </button>
              {date <= today && <DayRow date={date} moods={moods} style={{ padding: "0 15px 11px" }} />}
            </div>
          )}

          {diary.loaded && <UnlinkedPhotos key={`photos-${date}`} date={date} entries={diary.entries} editing={editing !== null} onAdd={(refs) => addPhotosTo(date, refs, todays[0]?.id)} />}

          {/* その日が誕生日の人（人間図鑑から取り込んだ人） */}
          {people.book.people
            .map((p) => ({ p, b: p.deathDate ? null : birthdayOf(p) }))
            .filter(({ b }) => b !== null && nextOccurrence(b.md, date) === date)
            .map(({ p, b }) => (
              <button
                key={`bd-${p.id}`}
                type="button"
                onClick={() => openPerson({ kind: "person", id: p.id })}
                style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "0 2px", margin: "-6px 0 18px", color: TEXT_SUB, fontSize: "0.84rem" }}
              >
                🎂 {p.name}の誕生日{b?.year && Number(date.slice(0, 4)) > b.year ? `（${Number(date.slice(0, 4)) - b.year}歳）` : ""}<span style={{ color: TEXT_MUTED, fontSize: "0.74rem" }}>　{personLine(p)}</span>
              </button>
            ))}
          {reading[date] && (
            <p style={{ margin: "-6px 0 18px", padding: "0 2px", fontSize: "0.84rem", lineHeight: 1.7, color: TEXT_SUB, overflowWrap: "anywhere" }}>
              <span style={{ ...cardLabelStyle, display: "inline", marginRight: 10 }}>読了</span>
              {reading[date]}
            </p>
          )}

          {suggest.suggest?.date === date && <TodoSuggest items={suggest.suggest.items} today={today} onAdd={suggest.add} onClose={suggest.close} />}

          <DayMoney key={`money-${date}`} date={date} />

          {past.length > 0 && (
            <section>
              <span style={{ ...cardLabelStyle, fontSize: "0.78rem" }}>この日の過去</span>
              {past.map((e) => {
                const ago = Number(date.slice(0, 4)) - Number(e.date.slice(0, 4));
                return (
                  <div key={e.id} onClick={onDoubleTap(e.id, () => setEditing({ entry: e, date: e.date }))} style={{ ...glass, padding: "13px 16px 15px", marginBottom: 14 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "baseline", paddingBottom: 8, marginBottom: 10, borderBottom: `1px solid ${LINE}` }}>
                      <span style={{ ...NUM, fontWeight: 400, fontSize: "1.2rem", color: TEXT_MAIN }}>{e.date.slice(0, 4)}年</span>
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
            <button
              type="button"
              onClick={() => {
                if (date <= today) setBodyStart({ date, what: "condition" });
                onOpen("body");
              }}
              style={{ ...secondaryButtonStyle, width: "100%" }}
            >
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

      <VoiceFab label="日記を話して書く" onClick={() => write(true)} />
      <Fab label="日記を書く" onClick={() => write(false)} />

      {toTimeline && <ToTimelineSheet entry={toTimeline} geminiKey={geminiKey} onClose={() => setToTimeline(null)} />}

      {editing && (
        <DiaryEditor
          entry={editing.entry}
          date={editing.date}
          allTags={allTags}
          onSave={async (e0, prev) => {
            const upload = uploadNow(store); // 連携が切れていたら、押したこの流れの中でつなぎ直す
            homeAfter.current = false;
            const before = editing.entry?.text;
            const beforeDate = editing.entry?.date;
            // 同じ日に日記が2つできないように：新しく書いた日記・日付を動かした日記は、その日にもうある日記に足す（2026-12-21）
            const moved = Boolean(editing.entry && prev && prev !== e0.date);
            const target = firstOf(!editing.entry || moved ? diary.entries.filter((x) => x.id !== e0.id) : [], e0.date);
            const e = target ? mergeIntoDay(e0, target) : e0;
            await diary.save(e, target ? undefined : prev);
            if (target && moved && editing.entry) {
              await diary.remove(editing.entry);
              void store.removeDiaryIndex(editing.entry.id, editing.entry.date).catch(() => undefined);
            }
            suggest.find(e, before);
            indexOne(e, before, beforeDate);
            setSlide(0);
            setDate(e.date);
            void upload();
          }}
          onDelete={
            editing.entry
              ? async () => {
                  await diary.remove(editing.entry!);
                  ignorePhotos(diary.entries.find((x) => x.id === editing.entry!.id)?.photos ?? []);
                }
              : undefined
          }
          autoVoice={autoVoice}
          autoPhoto={autoPhoto}
          onClose={closeEditor}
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
      {photoImport && (
        <PastPhotoImport entries={diary.entries} attach={diary.attachPhotos} onClose={() => setPhotoImport(false)} />
      )}
      {photo && <PhotoViewer refs={photo.refs} start={photo.index} onClose={() => setPhoto(null)} />}
    </div>
  );
};

export default HibiSection;
