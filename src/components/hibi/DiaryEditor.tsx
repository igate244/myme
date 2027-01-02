// src/components/hibi/DiaryEditor.tsx — 日記を書く・直すシート（全画面）
//
// 10年日記の書き味に近づける：開いたらすぐ本文が打てる、日付・タグ・場所・写真は下に小さく。
import React, { useEffect, useRef, useState } from "react";
import type { DiaryEntry } from "../../domain/models";
import { shrinkImage, videoPoster } from "../../utils/image";
import { LocateError, locateHere } from "../../utils/locate";
import { enqueue, resolveRef, resolveRefs } from "./uploadQueue";
import { ignoreRemoved } from "./photoIgnore";
import { newId } from "../../utils/id";
import DiaryPhoto from "./DiaryPhoto";
import { useVoiceWriter } from "../ai/useVoiceWriter";
import VoiceTodoPanel from "../ai/VoiceTodoPanel";
import type { VoiceTodo } from "../../domain/aiDiary";
import { clearDraft, readDraft, settleDraft, writeDraft, type Draft } from "../../domain/diaryDraft";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import {
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  BG_COLOR,
  LINE,
  LINE_2,
  SURFACE,
  ACCENT,
  TEXT_SUB,
  TEXT_MAIN,
  TEXT_MUTED,
  DANGER_COLOR,
  errorTextStyle,
  SOLID,
  lit,
  LIT_TEXT,
} from "../uiStyles";

/** 画面を閉じたあとで下書きに写真が足されたことを、日記の画面に知らせる */
export const DRAFT_EVENT = "myme:draft";
/** 今開いている書く画面 */
let openEditor: { key: string; add: (ref: string) => void } | null = null;

const WEEK = "日月火水木金土";
const dayLabel = (date: string): string => {
  const d = new Date(`${date}T00:00:00`);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`;
};

const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

const DiaryEditor: React.FC<{
  entry: DiaryEntry | null;
  date: string;
  allTags: string[];
  onSave: (entry: DiaryEntry, previousDate?: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
  /** 開いたらすぐ録音を始める（長押しメニューの「話して日記」） */
  autoVoice?: boolean;
  /** 開いたらすぐ写真を選ぶ画面を出す（ホームの「写真」） */
  autoPhoto?: boolean;
}> = ({ entry, date: initialDate, allTags, onSave, onDelete, onClose, autoVoice, autoPhoto }) => {
  const [draft] = useState(() => settleDraft(readDraft(entry, initialDate), entry, resolveRef));
  const [restored, setRestored] = useState(draft !== null);
  const [date, setDate] = useState(draft?.date ?? entry?.date ?? initialDate);
  const [text, setText] = useState(draft?.text ?? entry?.text ?? "");
  const [tags, setTags] = useState<string[]>(draft?.tags ?? entry?.tags ?? []);
  const [newTag, setNewTag] = useState("");
  const [place, setPlace] = useState(draft?.place ?? entry?.place ?? "");
  const [temp, setTemp] = useState<number | undefined>(draft ? draft.temp : entry?.temp);
  const [locating, setLocating] = useState(false);
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? entry?.photos ?? []);

  // 書いている途中を端末に控える（少し待ってから。閉じた・裏に回したときは待たずに）。保存・削除・捨てるで消す
  const firstRun = useRef(true);
  const unsaved = useRef<Draft | null>(null);
  const flushDraft = (): void => {
    if (unsaved.current) writeDraft(entry, initialDate, unsaved.current);
    unsaved.current = null;
  };
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    unsaved.current = { date, text, tags, place, temp, photos, at: Date.now() };
    const t = setTimeout(flushDraft, 400);
    return () => clearTimeout(t);
  }, [date, text, tags, place, temp, photos]);
  useEffect(() => {
    document.addEventListener("visibilitychange", flushDraft);
    return () => {
      document.removeEventListener("visibilitychange", flushDraft);
      flushDraft();
    };
  }, []);
  // 写真を読んでいる途中で閉じられても、読み終わった分を下書きに足せるように、いちばん新しい中身を持っておく
  const latest = useRef<Draft>({ date, text, tags, place, temp, photos, at: 0 });
  latest.current = { date, text, tags, place, temp, photos, at: 0 };
  const closedAt = useRef(0);
  const editorKey = entry?.id ?? `new:${initialDate}`;
  useEffect(() => {
    const me = { key: editorKey, add: (ref: string): void => setPhotos((p) => [...p, ref]) };
    openEditor = me;
    closedAt.current = 0;
    return () => {
      closedAt.current = Date.now();
      if (openEditor === me) openEditor = null;
    };
  }, []);
  const addPhoto = (ref: string): void => {
    if (closedAt.current === 0) {
      setPhotos((p) => [...p, ref]);
      return;
    }
    // もう一度同じ日記を開いているなら、そちらに出す
    if (openEditor?.key === editorKey) {
      openEditor.add(ref);
      return;
    }
    // 閉じたあとに日記が保存されていたら、そちらの文を優先できるように、時刻は閉じたときのまま（settleDraft）
    const base = readDraft(entry, initialDate) ?? { ...latest.current, at: closedAt.current };
    writeDraft(entry, initialDate, { ...base, photos: [...base.photos, ref] });
    window.dispatchEvent(new Event(DRAFT_EVENT));
  };
  const forgetDraft = (): void => {
    unsaved.current = null;
    clearDraft(entry, initialDate);
  };

  const discardDraft = (): void => {
    forgetDraft();
    firstRun.current = true; // 元に戻す分は控えない
    setDate(entry?.date ?? initialDate);
    setText(entry?.text ?? "");
    setTags(entry?.tags ?? []);
    setPlace(entry?.place ?? "");
    setTemp(entry?.temp);
    setPhotos(entry?.photos ?? []);
    setRestored(false);
  };
  /** この画面で外した写真（あとで「日記に出ていない写真」として出さないため） */
  const removed = useRef<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceTodos, setVoiceTodos] = useState<VoiceTodo[]>([]);
  const [panel, setPanel] = useState<"tag" | "place" | null>(null);
  const keyboardBox = useKeyboardViewport(); // キーボードの上に下の道具が乗るように
  const [menu, setMenu] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // ウィジェットから来たときは、まだ画面を押していないのでブラウザが選ぶ画面を開かせてくれない。押すところを上に出す
  const [askPhoto] = useState(() => autoPhoto === true && navigator.userActivation?.isActive === false);
  useEffect(() => {
    if (autoPhoto && !askPhoto) fileRef.current?.click();
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const voice = useVoiceWriter({
    onText: (t) => {
      setError(null);
      setText((cur) => (cur.trim() ? `${cur.replace(/\s+$/, "")}\n${t}` : t));
    },
    onTodos: (ts) => setVoiceTodos((cur) => [...cur, ...ts]),
    onError: setError,
    autoStart: autoVoice,
  });

  const tagChoices = [...new Set([...allTags, ...tags])];

  // 写真・動画は選んだらすぐ端末の待ちに入れる（uploadQueue）。日記はすぐ保存でき、ドライブへは裏で上げる
  //（写真はつながっていればすぐ、動画は Wi-Fi のとき）。2026-12-20、動画がその場で上がらなかったため
  const addPhotos = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0) return;
    setError(null);
    // 写真を先に（大きい動画は読むのに何分もかかることがあり、その間ずっと写真が出てこなかった：2026-12-26）
    const isMovie = (f: File): boolean => f.type.startsWith("video/");
    const list = Array.from(files);
    for (const file of [...list.filter((f) => !isMovie(f)), ...list.filter(isMovie)]) {
      setUploading((n) => n + 1);
      try {
        const stamp = `${date}_${Date.now()}`;
        let ref: string;
        if (isMovie(file)) {
          const poster = await videoPoster(file).catch((e: unknown) => {
            console.error(e);
            return null;
          });
          const ext = (file.name.match(/\.[A-Za-z0-9]+$/)?.[0] ?? ".mp4").toLowerCase();
          ref = await enqueue("video", file, poster, `${stamp}${ext}`);
        } else {
          // 大きい写真（長い辺1600px）と、一覧用の小さい写真（360px、20KBほど）
          const [big, small] = await Promise.all([shrinkImage(file), shrinkImage(file, 360, 0.72)]);
          ref = await enqueue("photo", big, small, `${stamp}.jpg`);
        }
        addPhoto(ref);
      } catch (e) {
        console.error(e);
        setError("この写真・動画は読めなかった");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  /** 「📍今の場所」：押したときだけ、今の県・市と気温を入れる */
  const fillHere = async (): Promise<void> => {
    setLocating(true);
    setError(null);
    try {
      const here = await locateHere();
      setPlace(here.place);
      setTemp(here.temp);
    } catch (e) {
      console.error(e);
      setError(e instanceof LocateError ? e.message : "今の場所がわかりませんでした");
    } finally {
      setLocating(false);
    }
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    const now = Date.now();
    const next: DiaryEntry = {
      id: entry?.id ?? `my-${newId()}`,
      date,
      text: text.replace(/\s+$/, ""),
      tags,
      source: entry?.source ?? "myme",
      createdAt: entry?.createdAt ?? now,
      updatedAt: now,
    };
    if (place.trim()) next.place = place.trim();
    if (place.trim() && temp !== undefined) next.temp = temp;
    if (photos.length > 0) next.photos = resolveRefs(photos); // 編集中に上がり終わった分は本物に
    if (entry?.source === "10nikki") next.edited = true;
    try {
      await onSave(next, entry && entry.date !== date ? entry.date : undefined);
      ignoreRemoved([...(entry?.photos ?? []), ...removed.current], next.photos ?? []);
      forgetDraft();
      onClose();
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
      setSaving(false);
    }
  };

  /** 下の道具の並びの1つ（アイコン＋小さい字） */
  const tool = (key: string, icon: React.ReactNode, label: string, onClick: () => void, opts: { active?: boolean; disabled?: boolean; color?: string } = {}): React.ReactNode => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      disabled={opts.disabled}
      style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", padding: "6px 0 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, color: opts.color ?? (opts.active ? ACCENT : TEXT_SUB), opacity: opts.disabled ? 0.5 : 1 }}
    >
      <span style={{ fontSize: "1.15rem", lineHeight: 1 }}>{icon}</span>
      <span style={{ fontSize: "0.62rem", whiteSpace: "nowrap" }}>{label}</span>
    </button>
  );

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column", ...keyboardBox }}>
      {/* 上：閉じる・日付・保存（消すは … の中） */}
      <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "calc(8px + env(safe-area-inset-top)) 8px 8px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} aria-label="やめる" style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.25rem", padding: "6px 10px" }}>
          ✕
        </button>
        <label style={{ flex: 1, textAlign: "center", fontWeight: 700, color: TEXT_MAIN, position: "relative", fontSize: "0.95rem" }}>
          {dayLabel(date)} <span style={{ color: TEXT_MUTED, fontSize: "0.75rem" }}>▾</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ position: "absolute", inset: 0, opacity: 0 }} aria-label="日付" />
        </label>
        {onDelete && (
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="この日記を消す" style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.82rem", padding: "6px 8px" }}>
            消す
          </button>
        )}
        <button type="button" onClick={() => void save()} disabled={saving || uploading > 0 || (!text.trim() && photos.length === 0)} style={{ ...primaryButtonStyle, width: "auto", padding: "7px 16px", fontSize: "0.9rem" }}>
          {saving ? "保存中" : "保存"}
        </button>
      </div>
      {menu && onDelete && (
        <div style={{ position: "absolute", top: "calc(56px + env(safe-area-inset-top))", right: 12, zIndex: 2, background: SOLID, border: `1px solid ${LINE_2}`, borderRadius: 12, padding: 4, boxShadow: "0 8px 24px #0008" }}>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              if (window.confirm("この日記を消していい？元には戻せないよ")) onDelete().then(
                () => {
                  forgetDraft();
                  onClose();
                },
                (e: unknown) => {
                  console.error(e);
                  setError("消せなかった。電波のいい所でもう一度やってみて");
                },
              );
            }}
            style={{ background: "transparent", border: "none", color: DANGER_COLOR, padding: "10px 16px", fontSize: "0.9rem" }}
          >
            この日記を消す
          </button>
        </div>
      )}

      {/* 本文 */}
      <div style={{ flex: 1, overflowY: "auto", padding: "14px 18px 16px", display: "flex", flexDirection: "column", gap: 12, maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {restored && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.78rem", color: TEXT_SUB, background: SURFACE, borderRadius: 10, padding: "8px 10px" }}>
            <span style={{ flex: 1 }}>書きかけの下書きから続けてるよ</span>
            <button type="button" onClick={discardDraft} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", textDecoration: "underline" }}>
              捨てる
            </button>
          </div>
        )}
        {voice.phase === "idle" &&
          voice.kept.map((v) => (
            <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.78rem", color: TEXT_SUB, background: SURFACE, borderRadius: 10, padding: "8px 10px" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                {Number(v.date.slice(5, 7))}/{Number(v.date.slice(8))}の録音（{mmss(v.sec)}）が残ってるよ
              </span>
              <button type="button" onClick={() => voice.retry(v)} style={{ background: "transparent", border: "none", color: ACCENT, fontSize: "0.78rem", fontWeight: 700, padding: "4px 0" }}>
                文章にする
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("この録音を捨てていい？")) voice.discard(v);
                }}
                style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.76rem", textDecoration: "underline", padding: "4px 0" }}
              >
                捨てる
              </button>
            </div>
          ))}
        {askPhoto && photos.length === 0 && uploading === 0 && (
          <button type="button" onClick={() => fileRef.current?.click()} style={{ alignSelf: "flex-start", ...lit, border: "none", borderRadius: 999, color: LIT_TEXT, fontSize: "0.9rem", fontWeight: 700, padding: "11px 20px" }}>
            写真・動画を選ぶ
          </button>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="今日はどんな日だった？"
          autoFocus={!entry && !askPhoto}
          style={{ width: "100%", flex: 1, minHeight: "34dvh", background: "transparent", border: "none", outline: "none", resize: "none", color: TEXT_MAIN, fontSize: "1.05rem", lineHeight: 1.85, padding: 0 }}
        />

        {photos.length > 0 && (
          <div data-side-scroll style={{ display: "flex", gap: 8, overflowX: "auto", overscrollBehaviorX: "contain", touchAction: "pan-x pan-y", paddingTop: 6 }}>
            {photos.map((id) => (
              <span key={id} style={{ position: "relative", flexShrink: 0 }}>
                <DiaryPhoto fileId={id} size={72} />
                <button
                  type="button"
                  aria-label="外す"
                  onClick={() => {
                    removed.current.push(id);
                    setPhotos((p) => p.filter((x) => x !== id));
                  }}
                  style={{ position: "absolute", top: 3, right: 3, width: 20, height: 20, borderRadius: 999, border: "none", background: "#000a", color: "#fff", fontSize: "0.7rem", lineHeight: "20px", padding: 0 }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {/* つけたタグ・場所（押すと直す） */}
        {(tags.length > 0 || place.trim()) && panel === null && (
          <button type="button" onClick={() => setPanel(tags.length > 0 ? "tag" : "place")} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", background: "transparent", border: "none", padding: 0, textAlign: "left", fontSize: "0.78rem", color: TEXT_MUTED }}>
            {tags.map((t) => (
              <span key={t} style={{ border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "1px 8px" }}>#{t}</span>
            ))}
            {place.trim() && <span>📍 {place}{temp !== undefined ? `  ${temp}℃` : ""}</span>}
          </button>
        )}

        {error && <p style={{ ...errorTextStyle, margin: 0 }}>{error}</p>}
        {entry?.source === "10nikki" && <p style={{ margin: 0, fontSize: "0.72rem", color: TEXT_MUTED }}>10年日記から取り込んだ日記。直すと、あとで取り込み直しても上書きされないよ。</p>}
      </div>

      {/* タグ・場所を直すところ（下の道具の上に開く） */}
      {panel === "tag" && (
        <div style={{ borderTop: `1px solid ${LINE}`, padding: "10px 14px", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", maxHeight: "30dvh", overflowY: "auto" }}>
          {tagChoices.map((t) => (
            <button key={t} type="button" onClick={() => setTags((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]))} style={chipStyle(tags.includes(t))}>
              #{t}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const t = newTag.trim().replace(/^#/, "");
              if (t && !tags.includes(t)) setTags((p) => [...p, t]);
              setNewTag("");
            }}
          >
            <input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="新しいタグ" style={{ ...inputStyle, width: 120, padding: "5px 10px", fontSize: "0.8rem" }} />
          </form>
        </div>
      )}
      {panel === "place" && (
        <div style={{ borderTop: `1px solid ${LINE}`, padding: "10px 14px", display: "flex", gap: 8, alignItems: "center" }}>
          <input
            value={place}
            onChange={(e) => {
              setPlace(e.target.value);
              setTemp(undefined); // 手で場所を変えたら、前の場所の気温は外す
            }}
            placeholder="場所（例：福岡県 福岡市）"
            style={{ ...inputStyle, fontSize: "0.9rem", flex: 1, minWidth: 0 }}
          />
          {temp !== undefined && place.trim() && <span style={{ fontSize: "0.85rem", color: TEXT_SUB, flexShrink: 0 }}>{temp}℃</span>}
          <button type="button" onClick={() => void fillHere()} disabled={locating} style={{ ...secondaryButtonStyle, padding: "8px 10px", fontSize: "0.82rem", flexShrink: 0 }}>
            {locating ? "調べ中…" : "📍 今の場所"}
          </button>
        </div>
      )}

      {voiceTodos.length > 0 && <VoiceTodoPanel todos={voiceTodos} onDone={() => setVoiceTodos([])} />}
      {/* 下の道具（声・写真・場所・タグ、右に文字数） */}
      <div style={{ display: "flex", alignItems: "center", borderTop: `1px solid ${LINE}`, padding: "2px 6px calc(2px + env(safe-area-inset-bottom))", background: BG_COLOR }}>
        {voice.phase === "rec"
          ? tool("voice", "■", `${mmss(voice.sec)} 止める`, voice.stop, { color: DANGER_COLOR })
          : tool("voice", "🎙", voice.phase === "busy" ? "文章に中…" : "話す", voice.start, { disabled: voice.phase === "busy" })}
        {tool("photo", "🖼", uploading > 0 ? "読み込み中" : "写真・動画", () => fileRef.current?.click(), { disabled: uploading > 0 })}
        {tool("place", "📍", locating ? "調べ中…" : place.trim() ? "場所" : "今の場所", () => {
          if (!place.trim() && panel !== "place") void fillHere();
          setPanel((p) => (p === "place" ? null : "place"));
        }, { active: panel === "place" || Boolean(place.trim()) })}
        {tool("tag", "#", "タグ", () => setPanel((p) => (p === "tag" ? null : "tag")), { active: panel === "tag" || tags.length > 0 })}
        <span style={{ flexShrink: 0, minWidth: 52, textAlign: "right", paddingRight: 8, fontSize: "0.7rem", color: TEXT_MUTED }}>{text.length}字</span>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => void addPhotos(e.target.files).then(() => { if (fileRef.current) fileRef.current.value = ""; })} />
      </div>
    </div>
  );
};

export default DiaryEditor;
