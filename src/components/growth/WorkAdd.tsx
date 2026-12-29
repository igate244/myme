// src/components/growth/WorkAdd.tsx — 作品の写真をまとめて入れる（2026-12-29）
//
// 何枚でも一度に選んで、だれの・いつの・種類を全部に付ける。ちがう写真だけ、押して直す。
// 表と裏・何枚も続く作文は「1点にまとめる」。置き場所に入れるのは使う側（onSave）。
import React, { useEffect, useRef, useState } from "react";
import { gradeOf, workKindLabel, type Work, type WorkKind } from "../../domain/growth";
import { shotDateOf } from "../../domain/shotDate";
import { useBackClose } from "../../hooks/useBackClose";
import { toDateString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import { shrinkPair } from "../../utils/image";
import FullPage from "../FullPage";
import WorkFields, { type Fields, type When } from "./WorkFields";
import { Count } from "./GrowthFeed";
import { childOf, type GrowthChild } from "./growthParts";
import { LINE, LINE_2, SOFT_TEXT, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, errorTextStyle, glass, iconButtonStyle, inputStyle, pickedGold, primaryButtonStyle, secondaryButtonStyle } from "../uiStyles";

/** 作文の字まで読める大きさ（長い辺）と、一覧用の大きさ */
const BIG = 2400;
const SMALL = 800;

export interface NewPhoto {
  big: Blob;
  small: Blob;
  w: number;
  h: number;
}
/** 入れる作品。photos の ref は、使う側が置き場所に入れてから付ける */
export interface NewWork {
  work: Omit<Work, "photos">;
  photos: NewPhoto[];
}

interface Item {
  key: string;
  photos: Array<NewPhoto & { url: string }>;
  /** 撮った日 */
  shot: string;
  /** この1点だけ変えたもの */
  own: { childId?: string; when?: When; kind?: WorkKind };
  note: string;
}

const today = (): string => toDateString(new Date());

const readShot = async (file: File): Promise<string> => {
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const now = today();
  const day = shotDateOf(head) ?? (file.lastModified ? toDateString(new Date(file.lastModified)) : now);
  return day > now ? now : day; // 時計のずれた写真で、先の日付にしない
};

type Props = {
  children: GrowthChild[];
  /** はじめに選んでおく子 */
  childId: string | null;
  /** 開いたらすぐ写真を選ぶ */
  autoPick?: boolean;
  onSave: (works: NewWork[], progress: (done: number) => void) => Promise<void>;
  onClose: () => void;
};

const WorkAdd: React.FC<Props> = ({ children, childId, autoPick, onSave, onClose }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [base, setBase] = useState<Fields>({ childId: childId ?? (children.length === 1 ? children[0].id : null), when: { mode: "shot" }, kind: "art" });
  const [picked, setPicked] = useState<string[]>([]);
  const [reading, setReading] = useState<{ done: number; all: number } | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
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
  const mayClose = (): boolean => saving === null && (items.length === 0 || window.confirm("まだ入れていない写真があるよ。やめる？"));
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
    setReading({ done: 0, all: files.length });
    for (const [i, f] of files.entries()) {
      try {
        const shot = await readShot(f);
        const pair = await shrinkPair(f, BIG, SMALL);
        if (!alive.current) return;
        const url = URL.createObjectURL(pair.small);
        urls.current.push(url);
        setItems((cur) => [...cur, { key: newId(), photos: [{ ...pair, url }], shot, own: {}, note: "" }]);
      } catch (e) {
        console.error(e);
        bad += 1;
      }
      if (!alive.current) return;
      setReading({ done: i + 1, all: files.length });
    }
    setReading(null);
    if (bad > 0) setError(`${bad}枚は読めなかった。ほかの写真はそのまま入れられるよ`);
  };

  const fieldsOf = (it: Item): Fields => ({ childId: it.own.childId ?? base.childId, when: it.own.when ?? base.when, kind: it.own.kind ?? base.kind });
  const chosen = items.filter((i) => picked.includes(i.key));
  const same = <T,>(list: T[]): T | null => (list.every((x) => JSON.stringify(x) === JSON.stringify(list[0])) ? (list[0] ?? null) : null);
  const shown: Fields =
    chosen.length === 0
      ? base
      : { childId: same(chosen.map((i) => fieldsOf(i).childId)), when: same(chosen.map((i) => fieldsOf(i).when)), kind: same(chosen.map((i) => fieldsOf(i).kind)) };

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
    setItems((cur) => cur.filter((i) => !picked.includes(i.key)));
    setPicked([]);
  };

  const noChild = items.some((i) => !fieldsOf(i).childId);
  const save = async (): Promise<void> => {
    if (items.length === 0 || noChild || reading || saving !== null) return;
    setError(null);
    setSaving(0);
    const now = Date.now();
    const works = items.map((it, i): NewWork => {
      const f = fieldsOf(it);
      const when = f.when ?? { mode: "shot" as const };
      return {
        work: {
          id: newId(),
          childId: f.childId as string,
          ...(when.mode === "grade" ? { nendo: when.nendo } : { date: when.mode === "date" ? when.date : it.shot }),
          kind: f.kind ?? "art",
          ...(it.note.trim() ? { note: it.note.trim() } : {}),
          createdAt: now + i, // 選んだ順に並ぶように
        },
        photos: it.photos.map(({ big, small, w, h }) => ({ big, small, w, h })),
      };
    });
    try {
      await onSave(works, (n) => alive.current && setSaving(n));
    } catch (e) {
      console.error(e);
      if (!alive.current) return;
      setSaving(null);
      setError("入れられなかった。写真はこのまま残っているから、もう一度押してみて");
    }
  };

  const tag = (it: Item): string => {
    const o = it.own;
    const f = fieldsOf(it);
    const child = f.childId ? childOf(children, f.childId) : null;
    const when = f.when?.mode === "grade" ? (gradeOf(child?.birthDate, f.when.nendo) ?? `${f.when.nendo}年度`) : (f.when?.mode === "date" ? f.when.date : it.shot).slice(2).replaceAll("-", "/");
    // 全部と同じものは出さない。撮った日だけは写真ごとにちがうので、いつも出す
    return [o.childId && child?.name, (o.when || f.when?.mode === "shot") && when, o.kind && workKindLabel(o.kind)].filter(Boolean).join("・");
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
              <button type="button" onClick={() => void save()} disabled={noChild || reading !== null || saving !== null} style={{ ...primaryButtonStyle, width: "auto", borderRadius: 999, padding: "9px min(18px, 4vw)", fontSize: "min(0.88rem, 4vw)", whiteSpace: "nowrap" }}>
                {saving !== null ? `入れてる ${saving}/${count}` : reading ? `読んでる ${reading.done}/${reading.all}` : `${count}点を入れる`}
              </button>
            )}
          </>
        }
      >
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void read(e.target.files); e.target.value = ""; }} />
        {error && <p style={{ ...errorTextStyle, margin: "0 0 10px" }}>{error}</p>}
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
            <p style={{ margin: "14px 2px 9px", fontSize: "0.78rem", color: noChild ? SOFT_TEXT : TEXT_MUTED }}>{noChild ? "だれの作品か、えらんでね" : chosen.length > 0 ? "ほかの写真は、そのまま" : "ちがうものだけ、写真を押して直せるよ"}</p>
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
                    <img src={it.photos[0].url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: picked.length > 0 && !on ? 0.5 : 1 }} />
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
