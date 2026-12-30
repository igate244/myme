// src/components/kiroku/RecordPage.tsx — 子どもの成長に残す画面。新しく残すときも、直すときも、この1枚（2026-12-30）
//
// 本人「この選択肢不要になったじゃん」（写真を入れる／文で書く）→「入力画面のUIは今がベスト？」→ 絵で決めた形：
//   上に写真・動画と文、下に だれの・いつ・印、いちばん下に「残す」。必ず選ぶのは「だれの」だけで、あとは写真か文のどちらか。
//   日付は写真を撮った日、印は言葉から、先に入れておく。何枚もまとめて入れるときは「1枚ずつ別に残す／1つにまとめる」。
// 大きい写真は、縮めたり作り直したりせず、選んだその場で1枚ずつ端末に写す（uploadQueue）。途中で閉じても、書きかけ（recordDraft）から続けられる。
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { WORK_KINDS, gradeChoicesOf, guessMark, isMovie, isWorkEntry, kidFields, kidsOf, kindFields, kindsLabel, kindsOf, type Work, type WorkPhoto } from "../../domain/growth";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry, GrowthLog } from "../../domain/models";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { pickDriveMovie } from "../../infrastructure/drivePicker";
import { diaryQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import FullPage from "../FullPage";
import PillSwitch from "../PillSwitch";
import type { When } from "../growth/WorkFields";
import WorkThumb from "../growth/WorkThumb";
import { Count } from "../growth/GrowthFeed";
import { PhotoSourceContext, childOf, namesOf, type GrowthChild } from "../growth/growthParts";
import DiaryPhoto from "../hibi/DiaryPhoto";
import { dropIfStaged, stillHere } from "../hibi/uploadQueue";
import { SOFT_TEXT, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, errorTextStyle, iconButtonStyle, pickedGold, primaryButtonStyle, secondaryButtonStyle, soft } from "../uiStyles";
import DriveMovie from "./DriveMovie";
import RecordFields, { Kids, dateText } from "./RecordFields";
import { readRecordDraft, writeRecordDraft, type RecordDraft, type Shot } from "./recordDraft";
import { diaryPhotosOf, photoProblem, stageDiaryPhoto, stageLinkedMovie, stageShot, type Made } from "./stagedPhotos";
import { useMymePhotos } from "./mymePhotos";

/** 1つの記録に付けられる数 */
const MAX_PHOTOS = 20;
const NO_ENTRIES: DiaryEntry[] = [];

export type Editing = { log: GrowthLog } | { work: Work };

type Props = {
  children: GrowthChild[];
  /** はじめに選んでおく子（しぼりこんでいる子） */
  childId?: string | null;
  /** 直す記録。無ければ新しく残す */
  edit?: Editing;
  /** 開いたらすぐ写真を選ぶ */
  autoPick?: boolean;
  /** 残す。だめなら例外 */
  onSave: (made: Made) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
};

/** 直す記録を、画面の形に */
const fromRecord = (e: Editing): RecordDraft => {
  const r = "log" in e ? e.log : e.work;
  const text = ("log" in e ? e.log.content : (e.work.note ?? "")).trim();
  const cut = text.indexOf("\n");
  const marks = "log" in e ? [...(e.log.tags as string[])] : [...kindsOf(e.work)];
  const photos = r.photos ?? [];
  return {
    id: r.id,
    shots: photos.map((p, i) => ({ key: `p${i}`, photos: [p], shot: null, own: {} })),
    kids: kidsOf(r).filter(Boolean),
    when: r.date ? { mode: "date", date: r.date } : r.nendo !== undefined ? { mode: "grade", nendo: r.nendo } : null,
    marks,
    title: cut < 0 ? text : text.slice(0, cut),
    body: cut < 0 ? "" : text.slice(cut + 1),
    mode: "one",
    of: JSON.stringify([text, kidsOf(r).length > 1 ? kidsOf(r) : r.childId, r.date, r.nendo, marks, photos.length]),
    at: 0,
  };
};
const blank = (kids: string[]): RecordDraft => ({ id: newId(), shots: [], kids, when: null, marks: null, title: "", body: "", mode: null, at: 0 });
const refsOf = (list: Shot[]): string[] => list.flatMap((s) => s.photos.map((p) => p.ref));
const same = <T,>(list: T[]): T | null => (list.every((x) => JSON.stringify(x) === JSON.stringify(list[0])) ? (list[0] ?? null) : null);
/** 書いたものがあるか（だれの・いつだけなら、書きかけにしない） */
const filled = (d: RecordDraft): boolean => d.shots.length > 0 || Boolean(d.title.trim() || d.body.trim());

const RecordPage: React.FC<Props> = ({ children, childId = null, edit, autoPick, onSave, onDelete, onClose }) => {
  const store = useLifeStore();
  const source = useMymePhotos();
  const box = useKeyboardViewport();
  const entries = useLiveOr(diaryQ, NO_ENTRIES);
  const [start] = useState(() => (edit ? fromRecord(edit) : blank(childId ? [childId] : children.length === 1 ? [children[0].id] : [])));
  const draftKey = edit ? start.id : "new";
  const [kept] = useState(() => readRecordDraft(draftKey, start.of));
  const [d, setD] = useState<RecordDraft>(kept ?? start);
  /** 書きかけから続けている */
  const [resumed, setResumed] = useState(kept !== null);
  const [picked, setPicked] = useState<string[]>([]);
  const [reading, setReading] = useState<{ done: number; all: number } | null>(null);
  const [drive, setDrive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  /** 残した・消したあとは、書きかけを置かない */
  const done = useRef(false);

  const change = (next: Partial<RecordDraft>): void => setD((cur) => ({ ...cur, ...next }));
  const setShots = (fn: (cur: Shot[]) => Shot[]): void => setD((cur) => ({ ...cur, shots: fn(cur.shots) }));

  useEffect(() => {
    alive.current = true;
    if (autoPick && !kept && navigator.userActivation?.isActive !== false) file.current?.click();
    // 書きかけの写真の控えが、もう無いことがある（長く置いたとき）
    if (kept)
      void stillHere(kept.shots.flatMap((s) => s.photos)).then((here) => {
        const lost = refsOf(kept.shots).filter((r) => !here.has(r));
        if (!alive.current || lost.length === 0) return;
        setShots((cur) => cur.map((s) => ({ ...s, photos: s.photos.filter((p) => here.has(p.ref)) })).filter((s) => s.photos.length > 0));
        setError(`書きかけの写真のうち${lost.length}枚は、もう端末に無かった。入れ直してね`);
      });
    return () => {
      alive.current = false;
    };
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touched = d !== start;
  useEffect(() => {
    if (done.current || !touched) return;
    writeRecordDraft(draftKey, filled(d) || edit ? { ...d, at: Date.now() } : null);
  }, [d, draftKey, touched, edit]);

  const { shots } = d;
  const many = !edit && shots.length > 1;
  const count = refsOf(shots).length;
  const each = many && (count > MAX_PHOTOS || (d.mode ?? (d.title.trim() || d.body.trim() ? "one" : "each")) === "each");
  const chosen = each ? shots.filter((s) => picked.includes(s.key)) : [];
  const today = getTodayString();
  const firstShot = shots.find((s) => s.shot)?.shot ?? null;

  /** 全部に付くもの */
  const baseWhen: When = d.when ?? (firstShot ? { mode: "shot" } : { mode: "date", date: today });
  const baseText = [d.title.trim(), d.body.trim()].filter(Boolean).join("\n");
  const guess = d.marks === null ? guessMark(baseText) : null;
  const baseMarks = d.marks ?? (guess ? [guess.id] : []);
  const whenOf = (s: Shot): When => s.own.when ?? baseWhen;
  const marksOf = (s: Shot): string[] => s.own.marks ?? baseMarks;
  const kidsFor = (s: Shot): string[] => s.own.kids ?? d.kids;

  const shownKids = chosen.length > 0 ? (same(chosen.map(kidsFor)) ?? []) : d.kids;
  const pickKids = (kids: string[]): void => (chosen.length > 0 ? own({ kids }) : change({ kids }));
  const shownWhen = chosen.length > 0 ? same(chosen.map(whenOf)) : baseWhen;
  const shownMarks = chosen.length > 0 ? (same(chosen.map(marksOf)) ?? []) : baseMarks;
  const own = (next: Shot["own"]): void => setShots((cur) => cur.map((s) => (picked.includes(s.key) ? { ...s, own: { ...s.own, ...next } } : s)));

  /** 言葉から先に付けた印は、絵・工作・作文を選んだら外す（絵に付けた子どもの言葉を、「言動」にしない） */
  const tidy = (list: string[]): string[] => (guess && list.some((id) => WORK_KINDS.some((k) => k.id === id)) ? list.filter((id) => id !== guess.id) : list);

  /* ---------------------------------------------------------- 写真 */
  /** 1つ読んで足す。閉じたあとに読み終わった分は捨てる */
  const take = async (read: () => Promise<{ photo: WorkPhoto; shot: string | null; from?: string }>): Promise<unknown> => {
    try {
      const { photo, shot, from } = await read();
      if (!alive.current) return void (await dropIfStaged([photo.ref]));
      setShots((cur) => [...cur, { key: newId(), photos: [photo], shot, own: {}, ...(from ? { from: [from] } : {}) }]);
      return null;
    } catch (e) {
      console.warn(e);
      return e;
    }
  };
  const readAll = async (list: Array<() => Promise<{ photo: WorkPhoto; shot: string | null; from?: string }>>): Promise<void> => {
    if (list.length === 0 || reading) return;
    setError(null);
    setReading({ done: 0, all: list.length });
    const bad: unknown[] = [];
    for (const [i, read] of list.entries()) {
      const e = await take(read);
      if (e) bad.push(e);
      if (!alive.current) return;
      setReading({ done: i + 1, all: list.length });
    }
    setReading(null);
    if (bad.length > 0) setError(`${list.length > 1 ? `${bad.length}個は入れられなかった。` : ""}${photoProblem(bad[0])}`);
  };
  const pickFiles = (list: FileList | null): Promise<void> => {
    const files = Array.from(list ?? []);
    const room = edit ? Math.max(0, MAX_PHOTOS - count) : files.length;
    return readAll(files.slice(0, room).map((f) => () => stageShot(f))).then(() => {
      if (files.length > room && alive.current) setError(`1つの記録に付けられる写真・動画は、${MAX_PHOTOS}個までだよ`);
    });
  };
  /** 選ぶ画面（Google）で選ぶと、その1本だけ MYME が読めるようになる。リンクがあれば、その動画だけを出す */
  const fromDrive = async (id: string | null): Promise<void> => {
    if (reading) return;
    setError(null);
    setReading({ done: 0, all: 1 });
    let one: { id: string; name: string } | null = null;
    try {
      one = await pickDriveMovie(id);
    } catch (e) {
      console.warn(e);
      if (alive.current) setError(photoProblem(e));
    }
    const bad = one && alive.current ? await take(async () => ({ photo: await stageLinkedMovie(one), shot: null })) : null;
    if (!alive.current) return;
    setReading(null);
    if (bad) setError(photoProblem(bad));
    else if (one) setDrive(false);
  };
  /** 今の記録に付いている写真は、残すまで捨てない（保存してあるものは dropIfStaged が触らない） */
  const drop = (test: (ref: string, s: Shot) => boolean): void => {
    const gone = shots.flatMap((s) => s.photos.filter((p) => test(p.ref, s)).map((p) => p.ref));
    setShots((cur) => cur.map((s) => ({ ...s, photos: s.photos.filter((p) => !gone.includes(p.ref)) })).filter((s) => s.photos.length > 0));
    setPicked([]);
    void dropIfStaged(gone).catch((e: unknown) => console.warn(e));
  };
  const join = (): void => {
    const [first] = chosen;
    setShots((cur) =>
      cur
        .filter((s) => s.key === first.key || !picked.includes(s.key))
        .map((s) => (s.key === first.key ? { ...s, photos: chosen.flatMap((c) => c.photos), from: chosen.flatMap((c) => c.from ?? []), own: { ...s.own, text: chosen.map((c) => c.own.text).filter(Boolean).join("\n") || undefined } } : s)),
    );
    setPicked([first.key]);
  };
  const split = (one: Shot): void => {
    setShots((cur) => cur.flatMap((s) => (s.key === one.key ? s.photos.map((p, k) => ({ ...s, key: k === 0 ? s.key : newId(), photos: [p], own: k === 0 ? s.own : { ...s.own, text: undefined } })) : [s])));
    setPicked([]);
  };

  /** その日の日記の写真。もう付けたものは出さない */
  const day = each ? null : baseWhen.mode === "date" ? baseWhen.date : baseWhen.mode === "shot" ? firstShot : null;
  const diary = useMemo(() => {
    const taken = new Set(shots.flatMap((s) => s.from ?? []));
    return day ? diaryPhotosOf(entries, day).filter((r) => !taken.has(r)) : [];
  }, [entries, day, shots]);

  /* ---------------------------------------------------------- 文 */
  /** 1行目で改行したら、続きへ */
  const setTitle = (v: string): void => {
    const cut = v.indexOf("\n");
    if (cut < 0) return change({ title: v });
    change({ title: v.slice(0, cut), body: [v.slice(cut + 1), d.body].filter(Boolean).join("\n") });
    requestAnimationFrame(() => {
      bodyRef.current?.focus();
      bodyRef.current?.setSelectionRange(0, 0);
    });
  };
  const backToTitle = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key !== "Backspace" || e.nativeEvent.isComposing || e.currentTarget.selectionStart !== 0 || e.currentTarget.selectionEnd !== 0) return;
    e.preventDefault();
    const cut = d.body.indexOf("\n");
    const at = d.title.length;
    change({ title: d.title + (cut < 0 ? d.body : d.body.slice(0, cut)), body: cut < 0 ? "" : d.body.slice(cut + 1) });
    requestAnimationFrame(() => {
      titleRef.current?.focus();
      titleRef.current?.setSelectionRange(at, at);
    });
  };

  /* ---------------------------------------------------------- 残す */
  const noChild = each ? shots.some((s) => kidsFor(s).length === 0) : d.kids.length === 0;
  const nothing = shots.length === 0 && !baseText;
  const lack = noChild ? "だれのか選ぶと残せるよ" : nothing ? "写真か文を入れると残せるよ" : null;

  const make = (r: { id: string; kids: string[]; when: When; shot: string | null; marks: string[]; text: string; photos: WorkPhoto[]; createdAt: number }): Made => {
    const when = r.when.mode === "grade" ? { nendo: r.when.nendo } : { date: r.when.mode === "date" ? r.when.date : (r.shot ?? today) };
    const asLog = (old?: GrowthLog): GrowthLog => {
      const { nendo: _n, photos: _p, childIds: _c, ...rest } = old ?? ({} as Partial<GrowthLog>);
      return { ...rest, id: r.id, ...kidFields(r.kids), date: "", ...when, content: r.text, tags: r.marks, createdAt: r.createdAt, ...(r.photos.length > 0 ? { photos: r.photos } : {}) };
    };
    const asWork = (old?: Work): Work => {
      const { date: _d, nendo: _n, note: _t, kind: _k, kinds: _ks, marks: _m, log: _l, childIds: _c, ...rest } = old ?? ({} as Partial<Work>);
      return { ...rest, id: r.id, ...kidFields(r.kids), ...when, ...kindFields(r.marks), photos: r.photos, ...(r.text ? { note: r.text } : {}), createdAt: r.createdAt };
    };
    // 直すときは、前からの種類のまま（ひとことの宛て先が変わらないように）
    if (edit) return "log" in edit ? { works: [], logs: [asLog(edit.log)] } : { works: [asWork(edit.work)], logs: [] };
    return isWorkEntry({ photos: r.photos.length, text: r.text, marks: r.marks }) ? { works: [asWork()], logs: [] } : { works: [], logs: [asLog()] };
  };
  const save = async (): Promise<void> => {
    if (lack || reading || saving) return;
    setError(null);
    setSaving(true);
    const now = Date.now();
    const list = each
      ? shots.map((s, i) => make({ id: s.key, kids: kidsFor(s), when: whenOf(s), shot: s.shot, marks: marksOf(s), text: (s.own.text ?? baseText).trim(), photos: s.photos, createdAt: now + i /* 選んだ順に並ぶように */ }))
      : [make({ id: d.id, kids: d.kids, when: baseWhen, shot: firstShot, marks: baseMarks, text: baseText, photos: shots.flatMap((s) => s.photos), createdAt: edit ? ("log" in edit ? edit.log : edit.work).createdAt : now })];
    try {
      done.current = true;
      await onSave({ works: list.flatMap((m) => m.works), logs: list.flatMap((m) => m.logs) });
      writeRecordDraft(draftKey, null);
    } catch (e) {
      console.error(e);
      done.current = false;
      if (!alive.current) return;
      setSaving(false);
      setError("残せなかった。書いたものはこのままだから、電波のいい所でもう一度押してみて");
    }
  };
  /** 書きかけを捨てて、はじめから（直しているときは、元の記録に戻す） */
  const restart = (): void => {
    const keep = new Set(refsOf(start.shots));
    void dropIfStaged(refsOf(shots).filter((r) => !keep.has(r)));
    writeRecordDraft(draftKey, null);
    setD(start);
    setPicked([]);
    setResumed(false);
    setError(null);
  };
  const remove = async (): Promise<void> => {
    if (!onDelete || !window.confirm(count > 0 ? "この記録を消す？（写真・動画は、ドライブの中には残るよ）" : "この記録を消す？")) return;
    setSaving(true);
    try {
      done.current = true;
      await onDelete();
      writeRecordDraft(draftKey, null);
    } catch (e) {
      console.error(e);
      done.current = false;
      if (!alive.current) return;
      setSaving(false);
      setError("消せなかった。もう一度やってみて");
    }
  };

  const tag = (s: Shot): string => {
    const kids = kidsFor(s).map((id) => childOf(children, id));
    const w = whenOf(s);
    const when = w.mode === "grade" ? gradeChoicesOf(kids.map((c) => c.birthDate), today).find((g) => g.nendo === w.nendo)?.label ?? `${w.nendo}年度` : (w.mode === "date" ? w.date : (s.shot ?? today)).slice(2).replaceAll("-", "/");
    // 全部と同じものは出さない。撮った日だけは写真ごとにちがうので、いつも出す
    return [s.own.kids && namesOf(kids), (s.own.when || w.mode === "shot") && when, s.own.marks && kindsLabel(s.own.marks)].filter(Boolean).join("・");
  };

  const grid = count > 2;
  const cell: React.CSSProperties = grid ? { aspectRatio: "1", minWidth: 0 } : { height: "100%", flexShrink: 0 };
  const addTile = (
    <button key="add" type="button" aria-label="写真・動画" disabled={reading !== null} onClick={() => file.current?.click()} style={{ ...tile, ...cell, ...soft, fontWeight: 600, ...(grid ? null : count === 0 ? { flexGrow: 1, width: "7rem" } : { flexGrow: 0, width: "4.3rem" }) }}>
      <CameraIcon />
      <span>{reading ? `${reading.done}/${reading.all}` : count === 0 ? "写真・動画" : "足す"}</span>
    </button>
  );
  const driveTile = (
    <button key="drive" type="button" aria-label="ドライブ" aria-expanded={drive} onClick={() => setDrive((v) => !v)} style={{ ...tile, ...cell, ...(grid ? null : { width: "4.3rem" }) }}>
      <DriveIcon />
      <span>ドライブ</span>
    </button>
  );
  const diaryTiles = diary.map((r, i) => (
    <span key={r} style={{ ...cell, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, overflow: "hidden", ...(grid ? null : { width: "4.3rem" }) }}>
      <DiaryPhoto fileId={r} size={124} onTap={() => void readAll([async () => ({ photo: await stageDiaryPhoto(store, r, day as string), shot: day, from: r })])} />
      <span aria-hidden="true" style={{ ...badge, right: 6, bottom: 6, fontSize: "0.9rem" }}>＋</span>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>日記の写真{i + 1}</span>
    </span>
  ));
  // 日記の写真が多いときは、ドライブが端に隠れないように前へ
  const tail = diary.length > 2 ? [driveTile, ...diaryTiles] : [...diaryTiles, driveTile];

  const photoTiles = each
    ? shots.map((s, i) => {
        const on = picked.includes(s.key);
        const text = tag(s);
        return (
          <button key={s.key} type="button" aria-pressed={on} aria-label={`写真${i + 1}`} onClick={() => setPicked((p) => (on ? p.filter((k) => k !== s.key) : [...p, s.key]))} style={{ ...cell, ...(grid ? null : { width: "6.1rem" }), position: "relative", padding: 0, border: "none", borderRadius: 14, overflow: "hidden", background: "transparent", outline: on ? "2px solid #c4a47b" : "none", outlineOffset: -2 }}>
            <WorkThumb photo={s.photos[0].ref} movie={isMovie(s.photos[0])} style={{ opacity: picked.length > 0 && !on ? 0.5 : 1 }} />
            {on && <span style={{ ...badge, ...pickedGold, top: 6, right: 6, fontWeight: 700 }}>✓</span>}
            {text && <span style={{ position: "absolute", left: 5, bottom: 5, maxWidth: "calc(100% - 10px)", fontSize: "0.62rem", color: "#fff", background: "rgba(0,0,0,0.58)", borderRadius: 6, padding: "1px 6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>}
            {s.photos.length > 1 && <span style={{ position: "absolute", left: -1, top: 0, width: 46, height: 28 }}><Count n={s.photos.length} /></span>}
          </button>
        );
      })
    : shots.flatMap((s) => s.photos).map((p, i) => (
        <span key={p.ref} style={{ ...cell, ...(grid ? null : { width: p.w / p.h > 1.15 ? "6.1rem" : "5.1rem" }), position: "relative", borderRadius: 14, overflow: "hidden" }}>
          <WorkThumb photo={p.ref} alt={`写真${i + 1}`} movie={isMovie(p)} />
          <button type="button" aria-label={`写真${i + 1}を外す`} onClick={() => drop((r) => r === p.ref)} style={{ position: "absolute", top: 0, right: 0, width: 38, height: 38, padding: 0, background: "none", border: "none" }}>
            <span style={{ ...badge, top: 6, right: 6, fontSize: "0.66rem" }}>✕</span>
          </button>
        </span>
      ));

  const mute = shots.flatMap((s) => s.photos).some((p) => p.mute);
  const unseen = shots.flatMap((s) => s.photos).filter((p) => p.type && !isMovie(p)).length;
  const label = edit ? "子どもの記録を直す" : "子どもの成長に残す";
  const summary = [each ? "" : baseWhen.mode === "grade" ? "学年だけ" : dateText(baseWhen.mode === "date" ? baseWhen.date : (firstShot ?? today)).replace(/（.）$/, ""), kindsLabel(shownMarks)].filter(Boolean).join("・");
  return (
    <PhotoSourceContext.Provider value={source}>
      <FullPage
        label={label}
        box={box}
        fill
        bodyProps={{ style: { paddingBottom: 4 } }}
        header={
          <>
            <button type="button" aria-label="閉じる" disabled={saving} onClick={onClose} style={{ ...iconButtonStyle, color: TEXT_SUB, padding: 8, marginLeft: -8 }}>
              ✕
            </button>
            <h1 style={{ flex: 1, margin: 0, fontSize: "min(1.02rem, 4.4vw)", fontWeight: 600, minWidth: 0, whiteSpace: "nowrap" }}>{label}</h1>
            {onDelete && (
              <button type="button" disabled={saving} onClick={() => void remove()} style={{ background: "none", border: "none", color: TEXT_MUTED, fontSize: "0.84rem", padding: "8px 2px" }}>
                消す
              </button>
            )}
          </>
        }
        footer={
          <>
            {/* 文字を打っている間も、だれのかはここで選べる */}
            <div className="only-on-kb" style={{ alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div style={{ flex: "0 1 auto", minWidth: 0, maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none" }}>
                <div style={{ width: "max-content" }} onMouseDown={(e) => e.preventDefault() /* 押しても文字盤を閉じない */}>
                  <Kids value={shownKids} children={children} onChange={pickKids} />
                </div>
              </div>
              <span style={{ flex: "1 1 0", minWidth: 0, textAlign: "right", fontSize: "0.75rem", color: TEXT_MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{summary}</span>
            </div>
            <button type="button" onClick={() => void save()} disabled={lack !== null || reading !== null || saving} style={{ ...primaryButtonStyle, borderRadius: 14, padding: "14px 18px", fontSize: "1rem", ...(lack ? { background: "rgba(57,50,41,1)", color: "#a89a84", opacity: 1 } : null) }}>
              {saving ? "残している…" : reading ? `写真を読んでいる ${reading.done}/${reading.all}` : (lack ?? (each ? `${shots.length}${shots.some((s) => s.photos.length > 1) ? "点" : shots.some((s) => isMovie(s.photos[0])) ? "個" : "枚"}を残す` : "残す"))}
            </button>
          </>
        }
      >
        <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void pickFiles(e.target.files); e.target.value = ""; }} />
        {resumed && (
          <p style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 2px 10px", fontSize: "0.78rem", color: TEXT_SUB }}>
            <span style={{ flex: 1 }}>{edit ? "直しかけの続きだよ" : "書きかけの続きだよ"}</span>
            <button type="button" onClick={restart} style={small}>
              {edit ? "元に戻す" : "消してはじめから"}
            </button>
          </p>
        )}
        <div role="group" aria-label="写真と動画" {...(grid ? { style: { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 } } : { className: "record-row", style: { display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", margin: "0 -16px", padding: "0 16px" } as React.CSSProperties })}>
          {photoTiles}
          {addTile}
          {tail}
        </div>
        {diary.length > 0 && count === 0 && <p className="record-row-note" style={hint}>{day === today ? "＋の付いた写真は、今日の日記の写真。押すと付く" : "＋の付いた写真は、その日の日記の写真。押すと付く"}</p>}
        {unseen > 0 && <p style={hint}>{unseen}枚は、ここでは大きく出せない形（HEIC など）。元の写真はそのままドライブに残って、ドライブで開けるよ</p>}
        {mute && <p style={hint}>音が、スマホのブラウザでは鳴らない形の動画がある（ビデオカメラに多い形）。残したあとは、押すとドライブで開いて、音も出るよ</p>}
        {drive && <DriveMovie busy={reading !== null} onPick={(id) => void fromDrive(id)} />}
        {error && <p role="alert" style={{ ...errorTextStyle, margin: "9px 2px 0" }}>{error}</p>}

        {many && (
          <div style={{ marginTop: 12 }}>
            <PillSwitch
              label="残し方"
              fill
              items={[{ id: "each", label: "1枚ずつ別に残す" }, { id: "one", label: "1つにまとめる" }]}
              value={each ? "each" : "one"}
              onChange={(mode) => {
                setPicked([]);
                if (mode === "one" && count > MAX_PHOTOS) return setError(`1つにまとめられるのは、${MAX_PHOTOS}個までだよ`);
                change({ mode });
              }}
            />
          </div>
        )}
        {each &&
          (chosen.length === 0 ? (
            <p style={hint}>写真を押すと、その1枚だけ直せるよ</p>
          ) : (
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 7, margin: "10px 0 0" }}>
              <span style={{ flex: "1 1 8rem", fontSize: "0.84rem", fontWeight: 600, color: SOFT_TEXT }}>えらんだ{chosen.length}点だけ直す</span>
              <button type="button" onClick={() => drop((_r, s) => picked.includes(s.key))} style={small}>
                外す
              </button>
              {chosen.length > 1 && (
                <button type="button" onClick={join} style={small}>
                  1点にまとめる
                </button>
              )}
              {chosen.length === 1 && chosen[0].photos.length > 1 && (
                <button type="button" onClick={() => split(chosen[0])} style={small}>
                  ばらす
                </button>
              )}
              <button type="button" onClick={() => setPicked([])} style={small}>
                やめる
              </button>
            </div>
          ))}

        {chosen.length > 0 ? (
          <div style={{ flex: "1 0 auto", padding: "14px 2px" }}>
            <Grow label="えらんだ写真のひと言" value={same(chosen.map((s) => s.own.text ?? baseText)) ?? ""} placeholder="ひと言（なくてもいい）" onChange={(v) => own({ text: v })} style={bodyText} />
          </div>
        ) : (
          <div style={{ flex: "1 0 auto", padding: "16px 2px 14px", minHeight: each ? 0 : "6.5rem" }} onClick={(e) => e.target === e.currentTarget && (d.body ? bodyRef : titleRef).current?.focus()}>
            <Grow at={titleRef} label={each ? "全部に付くひと言" : "何があった？"} value={d.title} placeholder={each ? "全部に付くひと言（なくてもいい）" : "何があった？"} onChange={setTitle} style={each && !d.title ? { ...titleText, fontSize: "1rem", fontWeight: 500 } : titleText} />
            {d.title || d.body ? (
              <Grow at={bodyRef} label="つづき" value={d.body} placeholder="くわしく（なくてもいい）" onChange={(v) => change({ body: v })} onKeyDown={backToTitle} style={bodyText} />
            ) : (
              !each && <p style={{ ...hint, margin: "2px 0 0", pointerEvents: "none" }}>1行目が題になるよ。写真だけでもいい</p>
            )}
          </div>
        )}

        <RecordFields
          children={children}
          kids={shownKids}
          when={shownWhen}
          shot={chosen.length === 1 ? chosen[0].shot : firstShot}
          each={each && chosen.length !== 1}
          marks={shownMarks}
          why={chosen.length === 0 && guess ? (guess.word ? `「${guess.word}」から、${kindsLabel([guess.id])}を付けておいたよ` : `言葉から、${kindsLabel([guess.id])}を付けておいたよ`) : null}
          onKids={pickKids}
          onWhen={(when) => (chosen.length > 0 ? own({ when }) : change({ when }))}
          onMarks={(marks) => {
            const list = tidy(marks);
            if (chosen.length > 0) own({ marks: list });
            else change({ marks: list });
          }}
        />
      </FullPage>
    </PhotoSourceContext.Provider>
  );
};

/** 中身に合わせて高くなる、枠の無い文の欄 */
const Grow: React.FC<{ at?: React.RefObject<HTMLTextAreaElement | null>; label: string; value: string; placeholder: string; onChange: (v: string) => void; onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; style: React.CSSProperties }> = ({ at, label, value, placeholder, onChange, onKeyDown, style }) => {
  const own = useRef<HTMLTextAreaElement>(null);
  const inner = at ?? own;
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, style.fontSize, inner]);
  return (
    <textarea
      ref={inner}
      aria-label={label}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      style={{ display: "block", width: "100%", padding: 0, border: "none", outline: "none", background: "transparent", resize: "none", overflow: "hidden", boxSizing: "border-box", fontFamily: "inherit", ...style }}
    />
  );
};

const titleText: React.CSSProperties = { fontSize: "1.24rem", fontWeight: 600, lineHeight: 1.5, color: TEXT_MAIN };
const bodyText: React.CSSProperties = { fontSize: "1rem", lineHeight: 1.75, color: TEXT_SUB, minHeight: "1.75em" };
const tile: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: 2, borderRadius: 14, border: "none", background: SURFACE_2, color: TEXT_SUB, fontSize: "min(0.78rem, 14px)", whiteSpace: "nowrap", overflow: "hidden" };
const badge: React.CSSProperties = { position: "absolute", width: 22, height: 22, borderRadius: 999, background: "rgba(0,0,0,0.62)", color: "#fff", fontSize: "0.72rem", display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" };
const hint: React.CSSProperties = { margin: "8px 2px 0", fontSize: "0.77rem", lineHeight: 1.6, color: TEXT_MUTED };
const small: React.CSSProperties = { ...secondaryButtonStyle, borderRadius: 999, padding: "6px 12px", fontSize: "0.78rem", whiteSpace: "nowrap" };

const CameraIcon: React.FC = () => (
  <svg width="28" height="25" viewBox="0 0 30 26" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h3.600l1.900-3h8l1.900 3h3.600A2.500 2.500 0 0 1 27 8.500v12a2.500 2.500 0 0 1-2.500 2.500h-19A2.500 2.500 0 0 1 3 20.500z" />
    <circle cx="15" cy="14" r="4.7" />
  </svg>
);
const DriveIcon: React.FC = () => (
  <svg width="24" height="22" viewBox="0 0 24 22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M8.500 2h7l7 12-3.500 6h-14l-3.500-6zM8.500 2l7 12h7M15.500 2l-10.500 18M1.500 14h14" />
  </svg>
);

export default RecordPage;
