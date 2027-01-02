// src/family/AskPage.tsx — sukulog の「AIに聞く」（2027-01-02 本人「すくログからもAI検索できる？」）
//
// 聞くのも答えを残すのもサーバー（functions/familyAsk.js）。鍵はこの端末には来ない。写真も送らない。
// 前に聞いたことは、聞いた本人にだけ見える。待っている間に閉じても、答えはサーバーに残るので、次に開くと出る。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isMovie, kindsLabel, kindsOf, logText, type Work } from "../domain/growth";
import RichText from "../components/ai/RichText";
import { AskInput } from "../components/ask/AskInput";
import FullPage from "../components/FullPage";
import WorkThumb from "../components/growth/WorkThumb";
import { dayText, kidsIn, namesOf, whenText, type GrowthChild } from "../components/growth/growthParts";
import { ACCENT, LINE, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, errorTextStyle } from "../components/uiStyles";
import { useBackClose } from "../hooks/useBackClose";
import { useKeyboardViewport } from "../hooks/useKeyboardViewport";
import { newId } from "../utils/id";
import { ApiError, getJson, sendJson } from "./api";
import { small } from "./ui";

interface Item {
  id: string;
  talk: string;
  q: string;
  answer: string;
  /** もとにした記録（作品の id か「log-記録の id」） */
  refs: string[];
  createdAt: number;
}
interface History {
  items: Item[];
  /** まだ答えを待っている質問 */
  waiting: string[];
  /** 今日、あと何回聞けるか */
  left: number;
}

const SEEN = 6;
const LOOK_EVERY = 3000;
/** 待つのは、サーバーがあきらめる時間（50秒）より少し長く */
const LOOK_TIMES = 22;

const ymd = (ms: number): string => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date(ms));
const plain = (s: string): string => s.replace(/[#*`>]+/g, "").replace(/\s+/g, " ").trim();
const line1: React.CSSProperties = { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const quiet: React.CSSProperties = { background: "none", border: "none", minHeight: 44, padding: "0 4px", fontSize: "0.84rem", color: ACCENT, whiteSpace: "nowrap", flexShrink: 0 };

const sorry = (e: unknown, owner: boolean): string => {
  const code = e instanceof ApiError ? (e.status === 0 ? "offline" : e.code) : "";
  if (code === "enough") return "今日はもうたくさん聞いたから、また明日ね";
  if (code === "no-key" || code === "key") return owner ? "AIの鍵が使えなかった。MYME の設定の「Gemini（AI）」を見てね" : "今はAIに聞けないみたい。このアプリに招待してくれた人に伝えてね";
  if (code === "busy") return "AIが混んでいるみたい。少し待って、もう一度聞いてみてね";
  if (code === "offline") return "つながらなかった。電波のいい所で、もう一度聞いてみてね";
  if (code === "long") return "質問が長すぎるみたい。300文字までにしてね";
  return "うまく答えられなかった。もう一度聞いてみてね";
};

type Props = {
  children: GrowthChild[];
  owner: boolean;
  /** 番号から記録を探す（消した記録なら無い） */
  find: (ref: string) => Work | undefined;
  onOpen: (w: Work, list: Work[]) => void;
  /** 招待から外れていた */
  onShut: () => void;
  onClose: () => void;
};

const AskPage: React.FC<Props> = ({ children, owner, find, onOpen, onShut, onClose }) => {
  const box = useKeyboardViewport();
  const [past, setPast] = useState<History | null>(null);
  const [talk, setTalk] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<{ id: string; q: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const alive = useRef(true);
  const last = useRef<HTMLElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const read = useCallback(async (): Promise<History | null> => {
    try {
      const h = await getJson<History>("ask");
      if (alive.current) setPast(h);
      return h;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) onShut();
      return null;
    }
  }, [onShut]);

  /** 返事が途中で切れても、答えはサーバーに残る。出るまで見に行く */
  const look = useCallback(async (id: string): Promise<Item | null> => {
    for (let i = 0; i < LOOK_TIMES && alive.current; i++) {
      const h = await read();
      const got = h?.items.find((x) => x.id === id);
      if (got) return got;
      if (h && !h.waiting.includes(id)) return null;
      await new Promise((r) => setTimeout(r, LOOK_EVERY));
    }
    return null;
  }, [read]);

  useEffect(() => {
    void read().then((h) => {
      if (!alive.current) return;
      if (!h) return setError("前に聞いたことを読めなかった。電波のいい所で、もう一度開いてみてね");
      const id = h.waiting[0];
      if (!id) return;
      // 前に閉じた時の質問が、まだ答えを待っている
      setPending({ id, q: "" });
      void look(id).then((x) => {
        if (!alive.current) return;
        setPending(null);
        if (x) setTalk(x.talk);
      });
    });
  }, [read, look]);

  // 「戻る」で、答えから最初の画面へ
  useBackClose(talk !== null, () => setTalk(null));

  const turns = useMemo(() => (past?.items ?? []).filter((x) => x.talk === talk), [past, talk]);
  /** 会話ごと。新しい順 */
  const talks = useMemo(() => {
    const by = new Map<string, Item[]>();
    for (const x of past?.items ?? []) by.set(x.talk, [...(by.get(x.talk) ?? []), x]);
    return [...by.values()].sort((a, b) => b[b.length - 1].createdAt - a[a.length - 1].createdAt);
  }, [past]);

  // 新しい質問の見出しが上に来るように（答えは上から読む）
  useEffect(() => {
    if (pending || turns.length > 0) requestAnimationFrame(() => last.current?.scrollIntoView?.({ block: "start" }));
  }, [pending, turns.length]);

  const run = async (): Promise<void> => {
    const asked = q.trim();
    if (!asked || pending) return;
    const id = newId();
    (document.activeElement as HTMLElement | null)?.blur();
    setPending({ id, q: asked });
    setQ("");
    setError(null);
    const keep = (item: Item, left?: number): void => {
      setPast((cur) => ({ items: [...(cur?.items ?? []).filter((x) => x.id !== item.id), item], waiting: [], left: left ?? cur?.left ?? 0 }));
      setTalk(item.talk);
    };
    try {
      const r = await sendJson<{ item: Item; left?: number }>("POST", "ask", { id, q: asked, ...(talk ? { talk } : {}) }, 62_000);
      if (alive.current) keep(r.item, r.left);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onShut();
      // 電波や時間切れで返事だけ切れた時は、答えが出ているかを見に行く
      const cut = !(e instanceof ApiError) || e.status === 0 || e.code === "failed" || e.code === "waiting";
      const got = cut ? await look(id) : null;
      if (!alive.current) return;
      if (got) keep(got);
      else {
        setError(sorry(e, owner));
        setQ((cur) => cur || asked);
      }
    } finally {
      if (alive.current) setPending(null);
    }
  };

  const remove = async (): Promise<void> => {
    if (!window.confirm(turns.length > 1 ? `この会話（${turns.length}問）を消す？` : "この質問と答えを消す？")) return;
    try {
      for (const t of turns) await sendJson("DELETE", `ask/${t.id}`);
      setTalk(null);
    } catch {
      setError("消せなかった。電波のいい所で、もう一度やってみてね");
    }
    await read();
  };

  const name = (i: number): string => children.at(i)?.name ?? "子ども";
  const examples = [`${name(-1)}は、どんなことができるようになった？`, `${name(0)}の発表会や行事は、いつあった？`, "去年の今ごろは、何をしてた？"];
  const left = past?.left;
  const none = left === 0;

  return (
    <FullPage
      label="AIに聞く"
      box={box}
      fill
      header={
        <>
          <button type="button" aria-label="閉じる" onClick={() => (talk ? (setTalk(null), setError(null)) : onClose())} style={{ background: SURFACE_2, border: "none", color: TEXT_MAIN, width: 44, height: 44, borderRadius: 999, flexShrink: 0 }}>
            {talk ? "‹" : "✕"}
          </button>
          <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "1.05rem", fontWeight: 600, ...line1 }}>AIに聞く</h1>
          {talk && !pending && (
            <button type="button" onClick={() => void remove()} style={{ ...quiet, color: TEXT_MUTED }}>
              消す
            </button>
          )}
        </>
      }
      footer={
        <>
          <AskInput value={q} placeholder={pending ? "答えを待っているよ" : talk ? "続けて聞く" : "聞きたいことを書く"} focus={false} can={!pending && !none} onChange={(v) => setQ(v.slice(0, 300))} onSend={() => void run()} />
          {left !== undefined && left <= 5 && <p style={{ ...small, margin: "7px 4px 0", textAlign: "right", fontSize: "0.74rem" }}>{none ? "今日はもうたくさん聞いたから、また明日ね" : `今日は、あと${left}回`}</p>}
        </>
      }
    >
      {!talk && !pending && (
        <>
          <p style={{ ...small, margin: "2px 2px 20px", lineHeight: 1.8 }}>成長の記録から探して答えるよ。写真の中身は見ていない。聞いたことは、ほかの家族の画面には出ない。</p>
          {past === null && !error ? (
            <p style={small}>読み込み中…</p>
          ) : talks.length === 0 ? (
            <div role="group" aria-label="聞き方の例">
              {examples.map((x) => (
                <button key={x} type="button" onClick={() => setQ(x)} style={{ display: "block", width: "100%", minHeight: 50, textAlign: "left", background: "transparent", border: "none", borderTop: `1px solid ${LINE}`, padding: "10px 2px", fontSize: "0.94rem", lineHeight: 1.6, color: TEXT_SUB, overflowWrap: "anywhere" }}>
                  {x}
                </button>
              ))}
            </div>
          ) : (
            <section aria-label="前に聞いたこと">
              <h2 style={{ margin: "0 2px 6px", fontSize: "0.84rem", fontWeight: 600, color: TEXT_SUB }}>前に聞いたこと</h2>
              {(all ? talks : talks.slice(0, SEEN)).map((t) => (
                <button key={t[0].talk} type="button" onClick={() => { setError(null); setTalk(t[0].talk); }} style={{ display: "flex", gap: 12, width: "100%", minHeight: 58, padding: "10px 2px", border: "none", borderTop: `1px solid ${LINE}`, background: "transparent", textAlign: "left", color: TEXT_MAIN }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ ...line1, fontSize: "0.94rem", fontWeight: 600 }}>{t[0].q}</span>
                    <span style={{ ...line1, fontSize: "0.78rem", color: TEXT_MUTED }}>{plain(t[0].answer).slice(0, 60)}</span>
                  </span>
                  <span style={{ flexShrink: 0, fontSize: "0.76rem", color: TEXT_MUTED, paddingTop: 3 }}>{dayText(ymd(t[t.length - 1].createdAt))}</span>
                </button>
              ))}
              {!all && talks.length > SEEN && (
                <button type="button" onClick={() => setAll(true)} style={{ ...quiet, display: "block", width: "100%" }}>
                  全部で{talks.length}件 ›
                </button>
              )}
            </section>
          )}
        </>
      )}
      {turns.map((t, i) => (
        <article key={t.id} ref={i === turns.length - 1 && !pending ? last : undefined} style={{ padding: i ? "18px 0 16px" : "0 0 16px", borderTop: i ? `1px solid ${LINE}` : "none", scrollMarginTop: 72 }}>
          <Ask text={t.q} />
          <RichText text={t.answer} size="0.96rem" />
          <Refs works={t.refs.flatMap((r) => find(r) ?? [])} children={children} onOpen={onOpen} />
        </article>
      ))}
      {pending && (
        <article ref={last} aria-live="polite" style={{ padding: turns.length ? "18px 0" : 0, borderTop: turns.length ? `1px solid ${LINE}` : "none", scrollMarginTop: 72 }}>
          {pending.q && <Ask text={pending.q} />}
          <p style={{ ...small, margin: 0, lineHeight: 1.8 }}>{pending.q ? "記録を読んでいるよ…" : "さっきの質問の答えを待っているよ…"}</p>
        </article>
      )}
      {error && <p role="alert" style={{ ...errorTextStyle, marginTop: 14 }}>{error}</p>}
    </FullPage>
  );
};

const Ask: React.FC<{ text: string }> = ({ text }) => <h2 style={{ margin: "0 0 8px", fontSize: "1.12rem", lineHeight: 1.5, fontWeight: 700, color: ACCENT, overflowWrap: "anywhere" }}>{text}</h2>;

/** 答えのもとになった記録。押すと、その記録を大きく */
const Refs: React.FC<{ works: Work[]; children: GrowthChild[]; onOpen: (w: Work, list: Work[]) => void }> = ({ works, children, onOpen }) =>
  works.length === 0 ? null : (
    <div data-side-scroll role="group" aria-label="もとにした記録" style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", margin: "14px -16px 0", padding: "0 16px" }}>
      {works.map((w) => {
        const p = w.photos[0];
        const kids = kidsIn(children, w);
        const title = (w.log ? logText(w.log).title : w.note) || kindsLabel(w.log ? w.log.tags : kindsOf(w)) || "記録";
        return (
          <button key={w.id} type="button" aria-label={`${title}の記録を見る`} onClick={() => onOpen(w, works)} style={{ flex: "0 0 auto", width: "13.5rem", maxWidth: "78vw", minHeight: "3.5rem", display: "flex", alignItems: "stretch", padding: 0, border: "none", borderRadius: 13, overflow: "hidden", background: SURFACE_2, textAlign: "left", color: TEXT_MAIN }}>
            {p && (
              <span style={{ display: "block", width: "3.5rem", flexShrink: 0 }}>
                <WorkThumb photo={p.ref} movie={isMovie(p)} />
              </span>
            )}
            <span style={{ flex: 1, minWidth: 0, padding: "8px 12px" }}>
              <span style={{ ...line1, fontSize: "0.84rem", fontWeight: 600 }}>{title}</span>
              <span style={{ ...line1, fontSize: "0.74rem", color: TEXT_MUTED }}>{`${namesOf(kids)} ${w.date ? `${w.date.slice(0, 4)}年${dayText(w.date)}` : whenText(kids, w).split("・")[0]}`}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

export default AskPage;
