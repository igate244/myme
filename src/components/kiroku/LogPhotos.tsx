// src/components/kiroku/LogPhotos.tsx — 子どもの成長の「文で書く」に写真・動画を付ける所。その日の日記の写真からも選べる
import React, { useEffect, useMemo, useRef, useState } from "react";
import { isMovie, type WorkPhoto } from "../../domain/growth";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { diaryQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import WorkThumb from "../growth/WorkThumb";
import { PhotoSourceContext } from "../growth/growthParts";
import DiaryPhoto from "../hibi/DiaryPhoto";
import { dropIfStaged } from "../hibi/uploadQueue";
import { ACCENT, LINE_2, SURFACE_2, TEXT_MUTED, TEXT_SUB, errorTextStyle, inputStyle, secondaryButtonStyle, soft } from "../uiStyles";
import { pickDriveMovie } from "../../infrastructure/drivePicker";
import { driveIdIn, linkProblem } from "./linkedMovies";
import { diaryPhotosOf, photoProblem, stageDiaryPhoto, stageFile, stageLinkedMovie } from "./stagedPhotos";
import { useMymePhotos } from "./mymePhotos";

const NO_ENTRIES: DiaryEntry[] = [];
const SIZE = 74;
export const MAX_PHOTOS = 20;

type Props = {
  date: string;
  photos: WorkPhoto[];
  onChange: (fn: (cur: WorkPhoto[]) => WorkPhoto[]) => void;
  /** 読んでいる間は、保存を待ってもらう */
  onBusy: (busy: boolean) => void;
};

const LogPhotos: React.FC<Props> = ({ date, photos, onChange, onBusy }) => {
  const store = useLifeStore();
  const source = useMymePhotos();
  const entries = useLiveOr(diaryQ, NO_ENTRIES);
  const fromDiary = useMemo(() => diaryPhotosOf(entries, date), [entries, date]);
  const [reading, setReading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** 日記のどの写真を、どの印で付けたか（もう一度押したら外せるように） */
  const [taken, setTaken] = useState<Record<string, string>>({});
  /** ドライブの動画のリンクを貼る欄。閉じていれば null */
  const [link, setLink] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const fresh = useRef<string[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // 保存しないで閉じた分の写しを捨てる
      void dropIfStaged(fresh.current).catch((e: unknown) => console.error(e));
    };
  }, []);
  useEffect(() => onBusy(reading > 0), [reading]);

  /** 1枚ずつ読んで足す。閉じたあとに読み終わった分は捨てる */
  const take = async (read: () => Promise<WorkPhoto>): Promise<string | null> => {
    setReading((n) => n + 1);
    try {
      const p = await read();
      if (!alive.current) {
        await dropIfStaged([p.ref]);
        return null;
      }
      fresh.current.push(p.ref);
      onChange((cur) => [...cur, p]);
      return p.ref;
    } catch (e) {
      console.warn(e);
      if (alive.current) setError(photoProblem(e));
      return null;
    } finally {
      if (alive.current) setReading((n) => n - 1);
    }
  };
  const pick = async (list: FileList | null): Promise<void> => {
    setError(null);
    const files = Array.from(list ?? []);
    const room = Math.max(0, MAX_PHOTOS - photos.length);
    for (const f of files.slice(0, room)) await take(() => stageFile(f));
    if (files.length > room && alive.current) setError(`1つの記録に付けられる写真・動画は、${MAX_PHOTOS}個までだよ`);
  };
  /** 選ぶ画面（Google）で選ぶと、その1本だけ MYME が読めるようになる。リンクを貼ってあれば、その動画だけを出す */
  const fromDrive = async (): Promise<void> => {
    const text = (link ?? "").trim();
    const id = driveIdIn(text);
    if (text && !id) return setError(linkProblem(text));
    setError(null);
    setReading((n) => n + 1);
    try {
      const picked = await pickDriveMovie(id);
      if (!picked || !alive.current) return;
      if (await take(() => stageLinkedMovie(picked))) setLink(null);
    } catch (e) {
      console.warn(e);
      if (alive.current) setError(photoProblem(e));
    } finally {
      if (alive.current) setReading((n) => n - 1);
    }
  };
  const remove = (ref: string): void => {
    onChange((cur) => cur.filter((p) => p.ref !== ref));
    setTaken((cur) => Object.fromEntries(Object.entries(cur).filter(([, v]) => v !== ref)));
    if (fresh.current.includes(ref)) void dropIfStaged([ref]);
  };
  const toggle = (raw: string): void => {
    if (reading > 0) return;
    setError(null);
    if (taken[raw]) remove(taken[raw]);
    else if (photos.length < MAX_PHOTOS) void take(() => stageDiaryPhoto(store, raw, date)).then((ref) => ref && alive.current && setTaken((cur) => ({ ...cur, [raw]: ref })));
  };

  return (
    <PhotoSourceContext.Provider value={source}>
      <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {photos.map((p, i) => (
          <span key={p.ref} style={{ position: "relative", width: SIZE, height: SIZE, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
            <WorkThumb photo={p.ref} alt={`写真${i + 1}`} movie={isMovie(p)} />
            <button type="button" aria-label={`写真${i + 1}を外す`} onClick={() => remove(p.ref)} style={{ position: "absolute", top: 0, right: 0, width: 36, height: 36, padding: 0, background: "none", border: "none" }}>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, margin: "4px 4px 0 auto", borderRadius: 999, background: "rgba(0,0,0,0.62)", color: "#fff", fontSize: "0.66rem" }}>✕</span>
            </button>
          </span>
        ))}
        {reading > 0 && <span role="status" aria-label="写真を読んでいる" style={{ ...tile, border: "none", background: SURFACE_2 }}>…</span>}
        <button type="button" disabled={photos.length >= MAX_PHOTOS} onClick={() => file.current?.click()} style={tile}>
          <span aria-hidden="true" style={{ fontSize: "1.25rem", lineHeight: 1 }}>＋</span>
          写真・動画
        </button>
        <button type="button" aria-expanded={link !== null} disabled={photos.length >= MAX_PHOTOS} onClick={() => { setError(null); setLink((v) => (v === null ? "" : null)); }} style={tile}>
          <span aria-hidden="true" style={{ fontSize: "1.25rem", lineHeight: 1 }}>＋</span>
          ドライブ
        </button>
      </div>
      {link !== null && (
        <div style={{ marginTop: 10, padding: "12px 12px 13px", borderRadius: 14, background: SURFACE_2 }}>
          <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_SUB, marginBottom: 7 }}>ドライブにある動画を付ける</span>
          <input type="url" inputMode="url" aria-label="動画のリンク" placeholder="リンクを貼る（空でもいい）" value={link} onChange={(e) => { setError(null); setLink(e.target.value); }} style={{ ...inputStyle, fontSize: "0.86rem" }} />
          <button type="button" disabled={reading > 0} onClick={() => void fromDrive()} style={{ ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, width: "100%", padding: "10px 14px", marginTop: 9, fontSize: "0.86rem" }}>
            {reading > 0 ? "読んでいる…" : link.trim() ? "この動画を選ぶ" : "選ぶ画面を開く"}
          </button>
          <p style={{ margin: "9px 0 0", fontSize: "0.72rem", lineHeight: 1.65, color: TEXT_MUTED }}>選んだその動画だけ、sukulog のサーバーに読む許可を付けるよ。見られるのは共有している人だけ。動画は元の場所のままで、写しも作らない</p>
        </div>
      )}
      {fromDiary.length > 0 && (
        <div role="group" aria-label="この日の日記の写真" style={{ marginTop: 12 }}>
          <span style={{ display: "block", fontSize: "0.76rem", color: TEXT_SUB, marginBottom: 7 }}>この日の日記の写真（押すと付く）</span>
          <DiaryPick photos={fromDiary} on={(r) => taken[r] !== undefined} onTap={toggle} />
        </div>
      )}
      {error && <p style={{ ...errorTextStyle, margin: "8px 0 0" }}>{error}</p>}
    </PhotoSourceContext.Provider>
  );
};

/** 日記の写真を横に並べて、押して選ぶ */
export const DiaryPick: React.FC<{ photos: string[]; on: (ref: string) => boolean; onTap: (ref: string) => void; size?: number }> = ({ photos, on, onTap, size = 60 }) => (
  <div data-side-scroll style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", padding: 3, margin: -3 }}>
    {photos.map((r) => (
      <span key={r} data-on={on(r)} style={{ position: "relative", flexShrink: 0, borderRadius: 12, padding: 2, boxShadow: `0 0 0 2px ${on(r) ? ACCENT : "transparent"}` }}>
        <DiaryPhoto fileId={r} size={size} onTap={() => onTap(r)} />
        {on(r) && <span aria-label="付けた" style={{ position: "absolute", right: 6, bottom: 6, width: 20, height: 20, borderRadius: 999, background: ACCENT, color: "#1a1613", fontSize: "0.7rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>✓</span>}
      </span>
    ))}
  </div>
);

const tile: React.CSSProperties = { width: SIZE, height: SIZE, borderRadius: 12, border: `1px dashed ${LINE_2}`, background: "transparent", color: TEXT_MUTED, fontSize: "min(0.72rem, 13px)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, padding: 0, flexShrink: 0 };

export default LogPhotos;
