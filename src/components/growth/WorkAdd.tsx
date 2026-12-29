// src/components/growth/WorkAdd.tsx — 作品の写真をまとめて入れる（2026-12-29）
//
// 何枚でも一度に選んで、だれの・いつの・種類を全部に付ける。ちがう写真だけ、押して直す。
// 表と裏・何枚も続く作文は「1点にまとめる」。
// 大きい写真は、縮めたり作り直したりせず、元のファイルのまま使う側に渡す（stage）。何十枚もメモリに抱えないように、選んだその場で1枚ずつ。
import React, { useEffect, useRef, useState } from "react";
import { gradeOf, kindFields, kindsLabel, type Work, type WorkKind, type WorkPhoto } from "../../domain/growth";
import { exifThumbOf, shotDateOf } from "../../domain/shotDate";
import { useBackClose } from "../../hooks/useBackClose";
import { toDateString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import { smallOf } from "../../utils/image";
import FullPage from "../FullPage";
import WorkFields, { type Fields, type When } from "./WorkFields";
import { Count } from "./GrowthFeed";
import { childOf, type GrowthChild } from "./growthParts";
import { LINE, LINE_2, SOFT_TEXT, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, errorTextStyle, glass, iconButtonStyle, inputStyle, pickedGold, primaryButtonStyle, secondaryButtonStyle } from "../uiStyles";

/** 一覧用の小さい写真の、長い辺 */
const SMALL = 800;

interface Item {
  key: string;
  /** url：小さい絵。ブラウザで開けない形で、小さい絵も無ければ null */
  photos: Array<WorkPhoto & { url: string | null }>;
  /** 撮った日 */
  shot: string;
  /** この1点だけ変えたもの */
  own: { childId?: string; when?: When; kinds?: WorkKind[] };
  note: string;
}

const today = (): string => toDateString(new Date());

const shotOf = (file: File, head: Uint8Array): string => {
  const now = today();
  const day = shotDateOf(head) ?? (file.lastModified ? toDateString(new Date(file.lastModified)) : now);
  return day > now ? now : day; // 時計のずれた写真で、先の日付にしない
};

/** 小さい写真と大きさ。HEIC などブラウザで開けない形は、中に入っている小さい絵だけ使う（元のファイルはそのまま残る） */
const readPhoto = async (file: File, head: Uint8Array): Promise<{ small: Blob | null; w: number; h: number; type?: string }> => {
  try {
    return await smallOf(file, SMALL);
  } catch (e) {
    // 写真ではないもの・こわれたものは入れない
    const heif = /hei[cf]|avif/i.test(file.type) || /\.(hei[cf]|avif|dng)$/i.test(file.name);
    if (!heif) throw e;
    const type = file.type || "image/heic";
    const inside = exifThumbOf(head);
    if (!inside) return { small: null, w: 4, h: 3, type };
    try {
      return { ...(await smallOf(new Blob([inside as BlobPart], { type: "image/jpeg" }), SMALL)), type };
    } catch {
      return { small: null, w: 4, h: 3, type };
    }
  }
};

type Props = {
  children: GrowthChild[];
  /** はじめに選んでおく子 */
  childId: string | null;
  /** 開いたらすぐ写真を選ぶ */
  autoPick?: boolean;
  /** 選んだ写真を端末に写して、その印（ref）を返す */
  stage: (original: File, small: Blob | null) => Promise<string>;
  /** 外した・やめた写真の写しを捨てる */
  unstage: (refs: string[]) => void;
  onSave: (works: Work[]) => Promise<void>;
  onClose: () => void;
};

const WorkAdd: React.FC<Props> = ({ children, childId, autoPick, stage, unstage, onSave, onClose }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [base, setBase] = useState<Fields>({ childId: childId ?? (children.length === 1 ? children[0].id : null), when: { mode: "shot" }, kinds: null });
  const [picked, setPicked] = useState<string[]>([]);
  const [reading, setReading] = useState<{ done: number; all: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** ブラウザで開けない形の写真の数 */
  const [unseen, setUnseen] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (autoPick && navigator.userActivation?.isActive !== false) file.current?.click();
    return () => {
      alive.current = false;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [guard, setGuard] = useState(0);
  const refsOf = (list: Item[]): string[] => list.flatMap((i) => i.photos.map((p) => p.ref));
  const mayClose = (): boolean => {
    if (saving || (items.length > 0 && !window.confirm("まだ入れていない写真があるよ。やめる？"))) return false;
    unstage(refsOf(items));
    return true;
  };
  const close = (): void => {
    if (mayClose()) onClose();
  };
  /** スマホの戻るボタンで来たとき。やめないなら、もう一度受け取れるように積み直す */
  const back = (): void => {
    if (mayClose()) onClose();
    else setGuard((n) => n + 1);
  };

  const read = async (list: FileList | null): Promise<void> => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setError(null);
    let bad = 0;
    let full = false;
    let unseen = 0;
    setReading({ done: 0, all: files.length });
    for (const [i, f] of files.entries()) {
      try {
        const head = new Uint8Array(await f.slice(0, 256 * 1024).arrayBuffer());
        const { small, w, h, type } = await readPhoto(f, head);
        const ref = await stage(f, small);
        if (!alive.current) {
          unstage([ref]);
          return;
        }
        if (type) unseen += 1;
        const url = small && URL.createObjectURL(small);
        if (url) urls.current.push(url);
        setItems((cur) => [...cur, { key: newId(), photos: [{ ref, w, h, ...(type ? { type } : {}), url }], shot: shotOf(f, head), own: {}, note: "" }]);
      } catch (e) {
        console.error(e);
        if (e instanceof Error && /quota/i.test(`${e.name} ${e.message}`)) full = true;
        bad += 1;
      }
      if (!alive.current) return;
      setReading({ done: i + 1, all: files.length });
    }
    setReading(null);
    setUnseen((n) => n + unseen);
    if (full) setError(`スマホの空きが足りなくて、${bad}枚は読めなかった。読めた分を先に入れてね`);
    else if (bad > 0) setError(`${bad}枚は読めなかった。ほかの写真はそのまま入れられるよ`);
  };

  const fieldsOf = (it: Item): Fields => ({ childId: it.own.childId ?? base.childId, when: it.own.when ?? base.when, kinds: it.own.kinds ?? base.kinds });
  const chosen = items.filter((i) => picked.includes(i.key));
  const same = <T,>(list: T[]): T | null => (list.every((x) => JSON.stringify(x) === JSON.stringify(list[0])) ? (list[0] ?? null) : null);
  const shown: Fields =
    chosen.length === 0
      ? base
      : { childId: same(chosen.map((i) => fieldsOf(i).childId)), when: same(chosen.map((i) => fieldsOf(i).when)), kinds: same(chosen.map((i) => fieldsOf(i).kinds)) };

  const change = (next: Partial<Fields>): void => {
    if (chosen.length === 0) {
      setBase((b) => ({ ...b, ...next }));
      return;
    }
    const own = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null)) as Item["own"];
    setItems((cur) => cur.map((i) => (picked.includes(i.key) ? { ...i, own: { ...i.own, ...own } } : i)));
  };
  const join = (): void => {
    const [first] = chosen;
    setItems((cur) => cur.filter((i) => i.key === first.key || !picked.includes(i.key)).map((i) => (i.key === first.key ? { ...i, photos: chosen.flatMap((c) => c.photos), note: chosen.map((c) => c.note).filter(Boolean).join("\n") } : i)));
    setPicked([first.key]);
  };
  const split = (it: Item): void => {
    setItems((cur) => cur.flatMap((i) => (i.key === it.key ? i.photos.map((p, k) => ({ ...i, key: k === 0 ? i.key : newId(), photos: [p], note: k === 0 ? i.note : "" })) : [i])));
    setPicked([]);
  };
  const drop = (): void => {
    unstage(refsOf(chosen));
    setItems((cur) => cur.filter((i) => !picked.includes(i.key)));
    setPicked([]);
  };

  const noChild = items.some((i) => !fieldsOf(i).childId);
  const noKind = items.some((i) => !fieldsOf(i).kinds);
  const lacking = noChild || noKind;
  const save = async (): Promise<void> => {
    if (items.length === 0 || lacking || reading || saving) return;
    setError(null);
    setSaving(true);
    const now = Date.now();
    const works = items.map((it, i): Work => {
      const f = fieldsOf(it);
      const when = f.when ?? { mode: "shot" as const };
      return {
        id: newId(),
        childId: f.childId as string,
        ...(when.mode === "grade" ? { nendo: when.nendo } : { date: when.mode === "date" ? when.date : it.shot }),
        ...kindFields(f.kinds ?? []),
        photos: it.photos.map(({ url: _url, ...p }) => p),
        ...(it.note.trim() ? { note: it.note.trim() } : {}),
        createdAt: now + i, // 選んだ順に並ぶように
      };
    });
    try {
      await onSave(works);
    } catch (e) {
      console.error(e);
      if (!alive.current) return;
      setSaving(false);
      setError("入れられなかった。写真はこのまま残っているから、もう一度押してみて");
    }
  };

  const tag = (it: Item): string => {
    const o = it.own;
    const f = fieldsOf(it);
    const child = f.childId ? childOf(children, f.childId) : null;
    const when = f.when?.mode === "grade" ? (gradeOf(child?.birthDate, f.when.nendo) ?? `${f.when.nendo}年度`) : (f.when?.mode === "date" ? f.when.date : it.shot).slice(2).replaceAll("-", "/");
    // 全部と同じものは出さない。撮った日だけは写真ごとにちがうので、いつも出す
    return [o.childId && child?.name, (o.when || f.when?.mode === "shot") && when, o.kinds && kindsLabel(o.kinds)].filter(Boolean).join("・");
  };

  const count = items.length;
  const title = chosen.length > 0 ? `えらんだ${chosen.length}点だけ直す` : count > 0 ? `${count}点ぜんぶに付ける` : "";
  return (
    <>
      <BackGuard key={guard} onBack={back} />
      <FullPage
        label="作品を入れる"
        header={
          <>
            <button type="button" aria-label="やめる" onClick={close} style={{ ...iconButtonStyle, color: TEXT_SUB, padding: 8, marginLeft: -8 }}>
              ✕
            </button>
            <h1 style={{ flex: 1, margin: 0, fontSize: "min(1.02rem, 4.4vw)", fontWeight: 600, minWidth: 0, whiteSpace: "nowrap" }}>作品を入れる</h1>
            {count > 0 && (
              <button type="button" onClick={() => void save()} disabled={lacking || reading !== null || saving} style={{ ...primaryButtonStyle, width: "auto", borderRadius: 999, padding: "9px min(18px, 4vw)", fontSize: "min(0.88rem, 4vw)", whiteSpace: "nowrap" }}>
                {saving ? "入れてる…" : reading ? `読んでる ${reading.done}/${reading.all}` : `${count}点を入れる`}
              </button>
            )}
          </>
        }
      >
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void read(e.target.files); e.target.value = ""; }} />
        {error && <p style={{ ...errorTextStyle, margin: "0 0 10px" }}>{error}</p>}
        {unseen > 0 && <p style={{ margin: "0 2px 10px", fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>{unseen}枚は、ここでは大きく出せない形（HEIC など）。元の写真はそのままドライブに残って、ドライブで開けるよ</p>}
        {count === 0 ? (
          <div style={{ ...glass, padding: "26px 20px", textAlign: "center" }}>
            <p style={{ margin: "0 0 16px", fontSize: "0.9rem", lineHeight: 1.8, color: TEXT_SUB }}>
              {reading ? `写真を読んでる ${reading.done}/${reading.all}` : "絵・工作・作文の写真を、何枚でもまとめてえらべるよ"}
            </p>
            {!reading && (
              <button type="button" onClick={() => file.current?.click()} style={{ ...primaryButtonStyle, width: "auto", borderRadius: 999, padding: "11px 26px" }}>
                写真をえらぶ
              </button>
            )}
          </div>
        ) : (
          <>
            <section style={{ ...glass, padding: "14px 14px 16px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 12 }}>
                <h2 style={{ flex: 1, margin: 0, fontSize: "0.9rem", fontWeight: 600, color: chosen.length > 0 ? SOFT_TEXT : TEXT_MAIN }}>{title}</h2>
                {chosen.length > 0 && (
                  <button type="button" onClick={() => setPicked([])} style={{ background: "none", border: "none", padding: 4, fontSize: "0.78rem", color: TEXT_MUTED }}>
                    えらぶのをやめる
                  </button>
                )}
              </div>
              <WorkFields value={shown} children={children} onChange={change} shot />
              {chosen.length === 1 && (
                <textarea
                  aria-label="ひとこと"
                  value={chosen[0].note}
                  placeholder="ひとこと（子どもの言葉など。なくてもいい）"
                  rows={2}
                  onChange={(e) => {
                    const v = e.target.value;
                    setItems((cur) => cur.map((i) => (i.key === chosen[0].key ? { ...i, note: v } : i)));
                  }}
                  style={{ ...inputStyle, marginTop: 12, fontSize: "0.9rem", lineHeight: 1.6, resize: "vertical" }}
                />
              )}
              {chosen.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 13, paddingTop: 12, borderTop: `1px solid ${LINE}` }}>
                  {chosen.length > 1 && <span style={{ flex: "1 1 100%", fontSize: "0.76rem", color: TEXT_MUTED, lineHeight: 1.5 }}>表と裏や、何枚も続く作文は、1点にまとめられるよ</span>}
                  <button type="button" onClick={drop} style={small}>
                    外す
                  </button>
                  {chosen.length > 1 && (
                    <button type="button" onClick={join} style={{ ...small, color: SOFT_TEXT }}>
                      1点にまとめる
                    </button>
                  )}
                  {chosen.length === 1 && chosen[0].photos.length > 1 && (
                    <button type="button" onClick={() => split(chosen[0])} style={small}>
                      ばらす
                    </button>
                  )}
                </div>
              )}
            </section>
            <p style={{ margin: "14px 2px 9px", fontSize: "0.78rem", color: lacking ? SOFT_TEXT : TEXT_MUTED }}>{noChild ? "だれの作品か、えらんでね" : noKind ? "種類をえらんでね（絵日記は「絵」と「作文」）" : chosen.length > 0 ? "ほかの写真は、そのまま" : "ちがうものだけ、写真を押して直せるよ"}</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 5 }}>
              {items.map((it, i) => {
                const on = picked.includes(it.key);
                const text = tag(it);
                return (
                  <button
                    key={it.key}
                    type="button"
                    aria-pressed={on}
                    aria-label={`写真${i + 1}`}
                    onClick={() => setPicked((p) => (on ? p.filter((k) => k !== it.key) : [...p, it.key]))}
                    style={{ position: "relative", aspectRatio: "1", padding: 0, border: "none", borderRadius: 10, overflow: "hidden", background: "transparent", outline: on ? "2px solid #c4a47b" : "none", outlineOffset: -2 }}
                  >
                    {it.photos[0].url ? (
                      <img src={it.photos[0].url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: picked.length > 0 && !on ? 0.5 : 1 }} />
                    ) : (
                      <span style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: SURFACE_2, color: TEXT_MUTED, fontSize: "0.76rem" }}>写真</span>
                    )}
                    {on && <span style={{ position: "absolute", top: 6, right: 6, width: 22, height: 22, borderRadius: 999, ...pickedGold, fontSize: "0.72rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>✓</span>}
                    {text && <span style={{ position: "absolute", left: 5, bottom: 5, maxWidth: "calc(100% - 10px)", fontSize: "0.62rem", color: "#fff", background: "rgba(0,0,0,0.58)", borderRadius: 6, padding: "1px 6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>}
                    {it.photos.length > 1 && <span style={{ position: "absolute", left: 0, top: 0, right: 0, height: 28 }}><span style={{ position: "absolute", left: -1, top: 0, width: 46, height: 28 }}><Count n={it.photos.length} /></span></span>}
                  </button>
                );
              })}
              <button type="button" onClick={() => file.current?.click()} disabled={reading !== null} style={{ aspectRatio: "1", border: `1px dashed ${LINE_2}`, borderRadius: 10, background: "transparent", color: TEXT_MUTED, fontSize: "0.8rem" }}>
                {reading ? `${reading.done}/${reading.all}` : "写真を足す"}
              </button>
            </div>
          </>
        )}
      </FullPage>
    </>
  );
};

const small: React.CSSProperties = { ...secondaryButtonStyle, padding: "7px 13px", fontSize: "0.8rem", whiteSpace: "nowrap" };

/** 戻るボタンを1回受け取る。やめなかったときは、key を変えて置き直す */
const BackGuard: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  useBackClose(true, onBack);
  return null;
};

export default WorkAdd;
