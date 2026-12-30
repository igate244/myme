// src/family/AddPage.tsx — 写真・動画を入れる（家族用アプリ）。聞くことを4つだけにして、大きく
import React, { useEffect, useRef, useState } from "react";
import { WORK_KINDS, gradeChoicesOf, isMovie, kidFields, kindFields, toggleKid, type WorkKind } from "../domain/growth";
import FullPage from "../components/FullPage";
import PlayMark from "../components/growth/PlayMark";
import { TOO_BIG, TooBig, movieType, readPhoto, type ReadPhoto } from "../components/growth/readPhoto";
import type { GrowthChild } from "../components/growth/growthParts";
import { LINE_2, SURFACE_2, TEXT_MUTED, errorTextStyle, inputStyle } from "../components/uiStyles";
import { useBackClose } from "../hooks/useBackClose";
import { getTodayString } from "../utils/dateUtils";
import { newId } from "../utils/id";
import type { Job } from "./local";
import { Pick, bigButton, small } from "./ui";

const MAX_BYTES = 60 * 1024 * 1024;
type Shot = ReadPhoto & { key: string; file: File; url: string | null };

const Ask: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <section style={{ marginTop: 24 }}>
    <h2 style={{ margin: "0 0 10px", fontSize: "1rem", fontWeight: 600 }}>
      {title}
      {hint && <span style={{ marginLeft: 10, fontSize: "0.8rem", fontWeight: 400, color: TEXT_MUTED }}>{hint}</span>}
    </h2>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{children}</div>
  </section>
);

type Props = { children: GrowthChild[]; childId: string | null; onSave: (jobs: Job[]) => Promise<void>; onClose: () => void };

const AddPage: React.FC<Props> = ({ children, childId, onSave, onClose }) => {
  const [shots, setShots] = useState<Shot[]>([]);
  const [kids, setKids] = useState<string[]>(childId ? [childId] : children.length === 1 ? [children[0].id] : []);
  const [nendo, setNendo] = useState<number | "now" | "old">("now");
  const [kinds, setKinds] = useState<WorkKind[]>([]);
  const [one, setOne] = useState(false);
  const [note, setNote] = useState("");
  const [reading, setReading] = useState<{ done: number; all: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (navigator.userActivation?.isActive !== false) file.current?.click();
    return () => {
      alive.current = false;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const close = (): boolean => {
    if (saving || (shots.length > 0 && !window.confirm("まだ入れていない写真があるよ。やめる？"))) return false;
    onClose();
    return true;
  };
  const [guard, setGuard] = useState(0);

  const read = async (list: FileList | null): Promise<void> => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setError(null);
    let bad = 0;
    let big = 0;
    let long = 0;
    setReading({ done: 0, all: files.length });
    for (const [i, f] of files.entries()) {
      if (f.size > MAX_BYTES && movieType(f) === null) big += 1;
      else {
        try {
          const p = await readPhoto(f);
          if (!alive.current) return;
          const url = p.small && URL.createObjectURL(p.small);
          if (url) urls.current.push(url);
          setShots((cur) => [...cur, { ...p, key: newId(), file: f, url }]);
        } catch (e) {
          console.error(e);
          if (e instanceof TooBig) long += 1;
          else bad += 1;
        }
      }
      if (!alive.current) return;
      setReading({ done: i + 1, all: files.length });
    }
    setReading(null);
    if (long > 0) setError(TOO_BIG);
    else if (big > 0) setError(`${big}枚は大きすぎて入れられない（60MBまで）`);
    else if (bad > 0) setError(`${bad}枚は読めなかった。ほかはそのまま入れられるよ`);
  };

  const grades = gradeChoicesOf(children.filter((c) => kids.includes(c.id)).map((c) => c.birthDate), getTodayString());
  const pickChild = (id: string): void => {
    setKids((cur) => toggleKid(cur, id, children.map((c) => c.id)));
    // 学年は子どもでちがうので、えらび直してもらう
    if (typeof nendo === "number") setNendo("old");
  };
  // えらんだら、「えらんでね」は消す
  useEffect(() => setError(null), [kids, nendo, kinds]);
  const count = one ? Math.min(1, shots.length) : shots.length;
  const lack = kids.length === 0 ? "だれの作品か、えらんでね" : nendo === "old" ? "いつの作品か、えらんでね" : kinds.length === 0 ? "どんな作品か、えらんでね" : null;
  const save = async (): Promise<void> => {
    if (shots.length === 0 || reading || saving) return;
    if (lack || nendo === "old") {
      setError(lack);
      return;
    }
    setSaving(true);
    setError(null);
    const now = Date.now();
    const jobs = (one || shots.length === 1 ? [shots] : shots.map((s) => [s])).map((list, i): Job => {
      const id = newId();
      return {
        id,
        createdAt: now + i,
        work: { id, ...kidFields(kids), ...(nendo === "now" ? { date: list[0].shot } : { nendo }), ...kindFields(kinds), ...(count === 1 && note.trim() ? { note: note.trim() } : {}), createdAt: now + i },
        photos: list.map((s) => ({ full: s.file, small: s.small, w: s.w, h: s.h, ...(s.type ? { type: s.type } : {}), ...(s.mute ? { mute: s.mute } : {}) })),
      };
    });
    try {
      await onSave(jobs);
    } catch (e) {
      console.error(e);
      if (!alive.current) return;
      setSaving(false);
      setError("スマホの空きが足りないかも。写真や動画を減らして、もう一度やってみてね");
    }
  };

  return (
    <>
      <BackGuard key={guard} onBack={() => { if (!close()) setGuard((n) => n + 1); }} />
      <FullPage
        label="作品を入れる"
        fill
        header={
          <>
            <button type="button" aria-label="やめる" onClick={() => void close()} style={{ background: SURFACE_2, border: "none", color: "inherit", width: 44, height: 44, borderRadius: 999, flexShrink: 0 }}>
              ✕
            </button>
            <h1 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 600 }}>作品を入れる</h1>
          </>
        }
      >
        <input ref={file} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void read(e.target.files); e.target.value = ""; }} />
        {shots.length === 0 ? (
          <div style={{ padding: "48px 0 0", textAlign: "center" }}>
            <p style={{ ...small, margin: "0 0 20px" }}>{reading ? `写真を読んでいる ${reading.done}/${reading.all}` : "絵・工作・作文の写真や動画を、何枚でもえらべるよ"}</p>
            {!reading && (
              <button type="button" onClick={() => file.current?.click()} style={bigButton}>
                写真をえらぶ
              </button>
            )}
            {error && <p style={errorTextStyle}>{error}</p>}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 8, overflowX: "auto", margin: "0 -16px", padding: "0 16px 4px", scrollbarWidth: "none", flexShrink: 0 }}>
              {shots.map((s, i) => (
                <span key={s.key} style={{ position: "relative", flex: "none", width: "8.2rem", height: "6.4rem", borderRadius: 14, overflow: "hidden", background: SURFACE_2 }}>
                  {s.url ? <img src={s.url} alt={`写真${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : <span style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", ...small }}>写真</span>}
                  {isMovie(s) && <PlayMark />}
                  <button type="button" aria-label={`写真${i + 1}を外す`} onClick={() => setShots((cur) => cur.filter((x) => x.key !== s.key))} style={{ position: "absolute", top: 0, right: 0, width: 40, height: 40, padding: 0, background: "none", border: "none" }}>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, margin: "4px 4px 0 auto", borderRadius: 999, background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: "0.72rem" }}>✕</span>
                  </button>
                </span>
              ))}
            </div>
            <p style={{ ...small, margin: "8px 0 0" }}>
              {reading ? `写真を読んでいる ${reading.done}/${reading.all}` : `${shots.length}枚えらんだ`}
              {!reading && (
                <button type="button" onClick={() => file.current?.click()} style={{ background: "none", border: "none", color: "#e4c59c", padding: "8px 10px", fontSize: "0.84rem" }}>
                  写真を足す
                </button>
              )}
            </p>
            {shots.length > 1 && (
              <Ask title="どう入れる？">
                <Pick wide on={!one} onClick={() => setOne(false)}>べつべつの作品</Pick>
                <Pick wide on={one} onClick={() => setOne(true)}>1つの作品</Pick>
              </Ask>
            )}
            <Ask title="だれの作品？" hint={children.length > 1 ? "いっしょなら、何人でも" : undefined}>
              {children.map((c) => (
                <Pick key={c.id} many wide={children.length <= 4} on={kids.includes(c.id)} onClick={() => pickChild(c.id)}>
                  {c.name}
                </Pick>
              ))}
            </Ask>
            <Ask title="いつの作品？">
              <Pick wide on={nendo === "now"} onClick={() => setNendo("now")}>さいきん</Pick>
              <Pick wide on={nendo !== "now"} onClick={() => setNendo("old")}>まえの学年</Pick>
              {nendo !== "now" && (
                <span style={{ display: "flex", flexWrap: "wrap", gap: 8, flexBasis: "100%", marginTop: 4 }}>
                  {grades.map((g) => (
                    <Pick key={g.nendo} on={nendo === g.nendo} onClick={() => setNendo(g.nendo)}>
                      {g.label}
                    </Pick>
                  ))}
                </span>
              )}
            </Ask>
            <Ask title="どんな作品？" hint="いくつでも">
              {WORK_KINDS.map((k) => (
                <Pick key={k.id} many wide on={kinds.includes(k.id)} onClick={() => setKinds((cur) => (cur.includes(k.id) ? cur.filter((x) => x !== k.id) : [...cur, k.id]))}>
                  {k.label}
                </Pick>
              ))}
            </Ask>
            {count === 1 && (
              <Ask title="ひとこと" hint="書かなくてもいいよ">
                <textarea aria-label="ひとこと" value={note} rows={2} maxLength={2000} placeholder="子どもが言ったことばなど" onChange={(e) => setNote(e.target.value)} style={{ ...inputStyle, borderRadius: 14, lineHeight: 1.6, resize: "vertical" }} />
              </Ask>
            )}
            <div style={{ position: "sticky", bottom: 0, margin: "auto -16px calc(-20px - env(safe-area-inset-bottom))", padding: "28px 16px calc(16px + env(safe-area-inset-bottom))", background: `linear-gradient(180deg, rgba(13,12,11,0), rgba(13,12,11,0.94) 26px)` }}>
              {error && <p role="alert" style={{ ...errorTextStyle, margin: "0 0 10px", textAlign: "center" }}>{error}</p>}
              <button type="button" onClick={() => void save()} disabled={reading !== null || saving} style={{ ...bigButton, ...(lack || reading ? { background: "#24211d", color: TEXT_MUTED, border: `1px solid ${LINE_2}` } : {}) }}>
                {saving ? "入れている…" : `${count}点を入れる`}
              </button>
            </div>
          </>
        )}
      </FullPage>
    </>
  );
};

/** 戻るボタンを1回受け取る。やめなかったときは、key を変えて置き直す */
const BackGuard: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  useBackClose(true, onBack);
  return null;
};

export default AddPage;
