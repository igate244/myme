// src/components/hibi/DiaryEditor.tsx — 日記を書く・直すシート（全画面）
//
// 10年日記の書き味に近づける：開いたらすぐ本文が打てる、日付・タグ・場所・写真は下に小さく。
import React, { useEffect, useRef, useState } from "react";
import type { DiaryEntry } from "../../domain/models";
import { DriveAuthError, driveService } from "../../infrastructure/GoogleDriveService";
import { shrinkImage, videoPoster } from "../../utils/image";
import { LocateError, locateHere } from "../../utils/locate";
import { joinPhoto, videoRef } from "../../domain/photos";
import { newId } from "../../utils/id";
import DiaryPhoto from "./DiaryPhoto";
import { saveThumb } from "./photoThumbs";
import { useLifeStore } from "../../domain/LifeStoreContext";
import {
  inputStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  chipStyle,
  BG_COLOR,
  LINE,
  TEXT_SUB,
  TEXT_MAIN,
  TEXT_MUTED,
  DANGER_COLOR,
  errorTextStyle,
} from "../uiStyles";

const WEEK = "日月火水木金土";
const dayLabel = (date: string): string => {
  const d = new Date(`${date}T00:00:00`);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`;
};

/* --------------------------------------------- 下書き（2026-12-20）：書いている途中で閉じても続きから */
interface Draft {
  date: string;
  text: string;
  tags: string[];
  place: string;
  temp?: number;
  photos: string[];
  at: number;
}
const draftKey = (entry: DiaryEntry | null): string => `myme.diaryDraft:${entry?.id ?? "new"}`;
const readDraft = (entry: DiaryEntry | null): Draft | null => {
  try {
    const v = JSON.parse(localStorage.getItem(draftKey(entry)) ?? "null") as Draft | null;
    if (!v || typeof v.text !== "string") return null;
    // 書いたものと同じなら下書きとしては扱わない
    const same = entry && v.text === entry.text && (v.photos ?? []).join() === (entry.photos ?? []).join() && v.date === entry.date;
    if (same || (!entry && !v.text.trim() && (v.photos ?? []).length === 0)) return null;
    return { date: v.date, text: v.text, tags: Array.isArray(v.tags) ? v.tags : [], place: v.place ?? "", temp: typeof v.temp === "number" ? v.temp : undefined, photos: Array.isArray(v.photos) ? v.photos : [], at: v.at ?? 0 };
  } catch {
    return null;
  }
};
const clearDraft = (entry: DiaryEntry | null): void => {
  try {
    localStorage.removeItem(draftKey(entry));
  } catch {
    /* 消せなくても困らない */
  }
};

const DiaryEditor: React.FC<{
  entry: DiaryEntry | null;
  date: string;
  allTags: string[];
  onSave: (entry: DiaryEntry, previousDate?: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}> = ({ entry, date: initialDate, allTags, onSave, onDelete, onClose }) => {
  const store = useLifeStore();
  const [draft] = useState(() => readDraft(entry));
  const [restored, setRestored] = useState(draft !== null);
  const [date, setDate] = useState(draft?.date ?? entry?.date ?? initialDate);
  const [text, setText] = useState(draft?.text ?? entry?.text ?? "");
  const [tags, setTags] = useState<string[]>(draft?.tags ?? entry?.tags ?? []);
  const [newTag, setNewTag] = useState("");
  const [place, setPlace] = useState(draft?.place ?? entry?.place ?? "");
  const [temp, setTemp] = useState<number | undefined>(draft ? draft.temp : entry?.temp);
  const [locating, setLocating] = useState(false);
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? entry?.photos ?? []);
  const changedRef = useRef(false);

  // 書いている途中を端末に控える（少し待ってから。保存・削除で消す）
  useEffect(() => {
    if (!changedRef.current) {
      changedRef.current = true;
      return;
    }
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey(entry), JSON.stringify({ date, text, tags, place, temp, photos, at: Date.now() } satisfies Draft));
      } catch {
        /* 控えられなくても書ける */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [entry, date, text, tags, place, temp, photos]);

  const discardDraft = (): void => {
    clearDraft(entry);
    setDate(entry?.date ?? initialDate);
    setText(entry?.text ?? "");
    setTags(entry?.tags ?? []);
    setPlace(entry?.place ?? "");
    setTemp(entry?.temp);
    setPhotos(entry?.photos ?? []);
    changedRef.current = false;
    setRestored(false);
  };
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(Boolean(entry?.place) || (entry?.tags.length ?? 0) > 0);
  const fileRef = useRef<HTMLInputElement>(null);

  const tagChoices = [...new Set([...allTags, ...tags])];

  const addPhotos = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0) return;
    setError(null);
    for (const file of Array.from(files)) {
      if (file.type.startsWith("video/")) {
        await addVideo(file);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        // 大きい写真（長い辺1600px）と、一覧用の小さい写真（360px、20KBほど）を両方ドライブに置く
        const [big, small] = await Promise.all([shrinkImage(file), shrinkImage(file, 360, 0.72)]);
        const stamp = `${date}_${Date.now()}`;
        const upload = async (): Promise<string> => {
          const full = await driveService.uploadPhoto(big, `${stamp}.jpg`);
          const thumb = await driveService.uploadPhoto(small, `${stamp}_小.jpg`);
          void saveThumb(store, thumb, small);
          return joinPhoto(full, thumb);
        };
        let id: string;
        try {
          id = await upload();
        } catch (e) {
          // ドライブにつながっていなければ、Google の確認を出してから1回だけやり直す
          if (!(e instanceof DriveAuthError)) throw e;
          await driveService.signIn();
          id = await upload();
        }
        setPhotos((p) => [...p, id]);
      } catch (e) {
        console.error(e);
        setError("写真をドライブに置けなかった。ドライブにつないでから、もう一度試して");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  /** 動画：ドライブに置いて、最初の1コマを一覧用の小さい絵としてクラウドに置く */
  const addVideo = async (file: File): Promise<void> => {
    setUploading((n) => n + 1);
    try {
      const poster = await videoPoster(file).catch((e: unknown) => {
        console.error(e);
        return null;
      });
      const ext = (file.name.match(/\.[A-Za-z0-9]+$/)?.[0] ?? ".mp4").toLowerCase();
      const name = `${date}_${Date.now()}${ext}`;
      let id: string;
      try {
        id = await driveService.uploadLargeFile(file, name);
      } catch (e) {
        if (!(e instanceof DriveAuthError)) throw e;
        await driveService.signIn();
        id = await driveService.uploadLargeFile(file, name);
      }
      if (poster) await saveThumb(store, `${id}#t`, poster);
      setPhotos((p) => [...p, videoRef(id)]);
    } catch (e) {
      console.error(e);
      setError("動画をドライブに置けなかった。電波のいいところで、もう一度試して");
    } finally {
      setUploading((n) => n - 1);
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
    if (photos.length > 0) next.photos = photos;
    if (entry?.source === "10nikki") next.edited = true;
    try {
      await onSave(next, entry && entry.date !== date ? entry.date : undefined);
      clearDraft(entry);
      onClose();
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
      setSaving(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "calc(10px + env(safe-area-inset-top)) 12px 10px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, border: "none", padding: "8px 6px" }}>
          やめる
        </button>
        <label style={{ flex: 1, textAlign: "center", fontWeight: 700, color: TEXT_MAIN, position: "relative" }}>
          {dayLabel(date)} ▾
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ position: "absolute", inset: 0, opacity: 0 }} aria-label="日付" />
        </label>
        <button type="button" onClick={() => void save()} disabled={saving || uploading > 0 || (!text.trim() && photos.length === 0)} style={{ ...primaryButtonStyle, width: "auto", padding: "8px 16px" }}>
          {saving ? "保存中" : "保存"}
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px 24px", display: "flex", flexDirection: "column", gap: 14, maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {restored && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.8rem", color: TEXT_SUB, border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 10px" }}>
            <span style={{ flex: 1 }}>書きかけの下書きから続けてるよ</span>
            <button type="button" onClick={discardDraft} style={{ ...secondaryButtonStyle, padding: "4px 10px", fontSize: "0.78rem" }}>
              下書きを捨てる
            </button>
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="今日はどんな日だった？"
          autoFocus={!entry}
          style={{ width: "100%", minHeight: "38dvh", background: "transparent", border: "none", outline: "none", resize: "none", color: TEXT_MAIN, fontSize: "1.05rem", lineHeight: 1.85, padding: 0 }}
        />
        <div style={{ textAlign: "right", fontSize: "0.72rem", color: TEXT_MUTED }}>{text.length}文字</div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {photos.map((id) => (
            <span key={id} style={{ position: "relative" }}>
              <DiaryPhoto fileId={id} size={84} />
              <button
                type="button"
                aria-label="外す"
                onClick={() => setPhotos((p) => p.filter((x) => x !== id))}
                style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 999, border: "none", background: "#000a", color: "#fff", fontSize: "0.8rem" }}
              >
                ×
              </button>
            </span>
          ))}
          {uploading > 0 && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>ドライブに置いています…</span>}
          <button type="button" onClick={() => fileRef.current?.click()} style={{ ...secondaryButtonStyle, padding: "8px 12px", fontSize: "0.85rem" }}>
            ＋ 写真・動画
          </button>
          <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => void addPhotos(e.target.files).then(() => { if (fileRef.current) fileRef.current.value = ""; })} />
          {!place.trim() && (
            <button
              type="button"
              onClick={() => {
                setShowMore(true);
                void fillHere();
              }}
              disabled={locating}
              style={{ ...secondaryButtonStyle, padding: "8px 12px", fontSize: "0.85rem" }}
            >
              {locating ? "調べ中…" : "📍 今の場所"}
            </button>
          )}
          {!showMore && (
            <button type="button" onClick={() => setShowMore(true)} style={{ ...secondaryButtonStyle, padding: "8px 12px", fontSize: "0.85rem" }}>
              ＃ タグ・場所
            </button>
          )}
        </div>

        {showMore && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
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
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                value={place}
                onChange={(e) => {
                  setPlace(e.target.value);
                  setTemp(undefined); // 手で場所を変えたら、前の場所の気温は外す
                }}
                placeholder="場所（例：宮崎県 日向市）"
                style={{ ...inputStyle, fontSize: "0.9rem", flex: 1, minWidth: 0 }}
              />
              {temp !== undefined && place.trim() && <span style={{ fontSize: "0.85rem", color: TEXT_SUB, flexShrink: 0 }}>{temp}℃</span>}
              <button type="button" onClick={() => void fillHere()} disabled={locating} style={{ ...secondaryButtonStyle, padding: "8px 10px", fontSize: "0.82rem", flexShrink: 0 }}>
                {locating ? "調べ中…" : "📍今の場所"}
              </button>
            </div>
          </>
        )}

        {error && <p style={errorTextStyle}>{error}</p>}
        {entry?.source === "10nikki" && <p style={{ margin: 0, fontSize: "0.74rem", color: TEXT_MUTED }}>10年日記から取り込んだ日記。直すと、あとで取り込み直しても上書きされないよ。</p>}
        {onDelete && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("この日記を消していい？元には戻せないよ")) void onDelete().then(() => {
                clearDraft(entry);
                onClose();
              });
            }}
            style={{ ...secondaryButtonStyle, color: DANGER_COLOR, borderColor: `${DANGER_COLOR}55`, alignSelf: "flex-start", marginTop: 12 }}
          >
            この日記を消す
          </button>
        )}
      </div>
    </div>
  );
};

export default DiaryEditor;
