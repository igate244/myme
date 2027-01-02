// src/components/ask/AskHost.tsx — 「AIに聞く」の画面。どのタブの上にも出せる（App に1つ置く。2026-12-26 夜）
//
// 本人「AIに聞くはもっとメインコンテンツとしてトップ画面に」「過去質問も出せるように」「個人のところにあるやつと完全に統合していい」。
// 入口はホームの下の帯（parts.tsx の AskDock）。検索の「AIに聞く」は、入れた言葉を持ってここを開くだけ。前の「自分についてAIに聞く」（知るの中）と検索の中のものは、ここに1つにした。
// MYME の全部の記録（一覧は domain/askSources.ts）をもとに答え、答えに続けて聞ける。質問と答えは全部 Firestore（users/{uid}/selfAsk）に残す（置き場所も形も前のまま）。
// 一度開いたら、閉じても裏に残す：答えを待つ間に閉じても、お金をかけて出した答えが消えない。10分のうちに開き直せば、続きから。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { clip } from "../../domain/askRecords";
import { useLifeStore } from "../../domain/LifeStoreContext";
import type { DiaryEntry } from "../../domain/models";
import { normalizeSelfAskRecord, talksOf, type AskMode, type SelfAskRecord } from "../../domain/selfAsk";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { GeminiError } from "../../infrastructure/gemini";
import { setHibiDate, type OpenFn } from "../../navigation";
import { selfAskQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { getTodayString } from "../../utils/dateUtils";
import EntryView from "../hibi/EntryView";
import ExportPage from "../export/ExportPage";
import { useDiary } from "../hibi/useDiary";
import { closeSearch } from "../search/openSearch";
import { ACCENT, BG_COLOR, chipStyle, errorTextStyle, LINE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import AskList, { TalkRow } from "./AskList";
import { yenText } from "./AskNotes";
import AskTurn, { Question, slash } from "./AskTurn";
import { onAskOpen, type AskOpen } from "./openAsk";
import { AskInput } from "./AskInput";
import { PastIcon } from "./parts";
import { useAsk } from "./useAsk";

/** 聞ける質問の例。まだ何も聞いていないときだけ出す（広い質問は熟考にする） */
const EXAMPLES: Array<[string, AskMode]> = [
  ["夏の旅行でいくら使った？", "normal"],
  ["出費が多かった月、何があった？", "normal"],
  ["体調がいい日はよく眠れてる？", "normal"],
  ["今年を全部ふり返って", "deep"],
];
const RECENT = 4;
const RESUME_MS = 10 * 60_000;
/** v2.24 までは端末に最近5問だけ控えていた（新しい順）。残っていれば Firestore へ移す */
const OLD_HISTORY_KEY = "myme.selfAsk";
const NO_HISTORY: SelfAskRecord[] = [];

const oldHistory = (): SelfAskRecord[] => {
  try {
    return (JSON.parse(localStorage.getItem(OLD_HISTORY_KEY) ?? "[]") as unknown[])
      .reverse()
      .map((x, i) => normalizeSelfAskRecord({ ...(x as object), id: `old-${i}-${Date.now()}`, createdAt: `${(x as { at?: string }).at ?? ""}T00:00:0${i}` }))
      .filter((r): r is SelfAskRecord => r !== null);
  } catch {
    return [];
  }
};

const text: React.CSSProperties = { background: "transparent", border: "none", minHeight: 44, padding: "0 6px", fontSize: "0.84rem", color: ACCENT, whiteSpace: "nowrap", flexShrink: 0 };
const icon: React.CSSProperties = { width: 44, height: 44, padding: 0, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", color: TEXT_SUB, flexShrink: 0 };

const scroll: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" };
const sheet: React.CSSProperties = { maxWidth: 640, margin: "0 auto", padding: "14px 16px 28px", boxSizing: "border-box" };

type Page = AskOpen["to"];
/** talk：どの会話の質問か（null は新しい会話） */
type Pending = { q: string; talk: string | null };

const AskRoom: React.FC<{ request: (AskOpen & { n: number }) | null; onClose: () => void; onOpen: OpenFn }> = ({ request, onClose, onOpen }) => {
  const open = request !== null;
  const store = useLifeStore();
  const [pending, setPending] = useState<Pending | null>(null);
  const busy = pending !== null;
  const ask = useAsk(open || busy);
  const diary = useDiary();
  const box = useKeyboardViewport();
  /** いちばん下に開いているもの（request.to）の上に重ねたもの */
  const [over, setOver] = useState<Page | null>(null);
  const [mode, setMode] = useState<AskMode>("normal");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<DiaryEntry | null>(null);
  /** 記録をファイルにする画面（ほかのAIに渡す） */
  const [exporting, setExporting] = useState(false);
  const saved = useLive(selfAskQ);
  // 保存できなかった答えは、アプリを閉じるまで見えるように残す
  const [unsaved, setUnsaved] = useState<SelfAskRecord[]>([]);
  const talks = useMemo(() => talksOf([...(saved.data ?? NO_HISTORY), ...unsaved]), [saved.data, unsaved]);
  const [talkId, setTalkId] = useState<string | null>(null);
  const talkRef = useRef(talkId);
  talkRef.current = talkId;
  const talk = talks.find((t) => t.id === talkId);
  const lastAt = useRef(0);
  const waiting = pending && pending.talk === talkId ? pending : null;
  const page: Page = over ?? request?.to ?? "talk";

  useBackClose(over !== null, () => setOver(null));
  useBackClose(exporting, () => setExporting(false));

  useEffect(() => {
    if (!request) {
      lastAt.current = Date.now();
      setOver(null);
      setExporting(false);
      return;
    }
    if (request.words) {
      setTalkId(null);
      setQ(request.words);
    } else if (!busy && Date.now() - lastAt.current > RESUME_MS) setTalkId(null);
    setError(null);
  }, [request]);

  useEffect(() => {
    void (async () => {
      const old = oldHistory();
      if (old.length === 0) return;
      const have = new Set((await store.get(selfAskQ)).map((r) => `${r.at}|${r.q}`));
      for (const r of old) if (!have.has(`${r.at}|${r.q}`)) await store.saveSelfAskRecord(r);
      localStorage.removeItem(OLD_HISTORY_KEY);
    })().catch((e: unknown) => console.error(e));
  }, [store]);

  // 新しい質問の見出しが上に来るように送る（答えは上から読む）
  const lastRef = useRef<HTMLElement>(null);
  const turnCount = talk?.turns.length ?? 0;
  useEffect(() => {
    if (open && page === "talk" && (waiting || turnCount > 0)) requestAnimationFrame(() => lastRef.current?.scrollIntoView?.({ block: "start" }));
  }, [open, page, talkId, turnCount, waiting !== null]);

  const run = async (question: string): Promise<void> => {
    const asked = question.trim();
    if (!asked || busy || !ask.ready || !ask.key) return;
    const from = talk;
    setPending({ q: asked, talk: talkId });
    setQ("");
    setError(null);
    try {
      const { result, usage, estimate } = await ask.run(asked, mode, from?.turns);
      const now = new Date();
      const id = `q${now.getTime()}`;
      const rec: SelfAskRecord = { id, ...(from ? { talk: from.id } : {}), q: asked, at: getTodayString(), createdAt: now.toISOString(), usage, estimate, ...result };
      // 待っている間にほかの会話を開いていたら、そのまま（答えは一覧に入る）
      if (talkRef.current === talkId) setTalkId(from?.id ?? id);
      lastAt.current = Date.now();
      void store.saveSelfAskRecord(rec).catch((e: unknown) => {
        console.error(e);
        setUnsaved((cur) => [...cur, rec]);
        setError("答えは出たけど、残せなかった。アプリを閉じるまでは見られる");
      });
    } catch (e) {
      console.error(e);
      if (talkRef.current === talkId) setQ((cur) => cur || asked);
      setError(e instanceof GeminiError ? e.message : "うまく答えられなかった");
    } finally {
      setPending(null);
    }
  };

  const remove = (): void => {
    if (!talk || !window.confirm(talk.turns.length > 1 ? `この会話（${talk.turns.length}問）を消す？` : "この質問と答えを消す？")) return;
    setTalkId(null);
    setUnsaved((cur) => cur.filter((r) => (r.talk ?? r.id) !== talk.id));
    void Promise.all(talk.turns.map((r) => store.deleteSelfAskRecord(r.id))).catch((e: unknown) => {
      console.error(e);
      setError("消せなかった。電波のいい所でもう一度やってみて");
    });
  };
  const show = (id: string | null): void => {
    setTalkId(id);
    setError(null);
    // 一覧から開いたとき：一覧を先に開いていれば、その上に重ねる（戻ると一覧）
    setOver(request?.to === "list" ? "talk" : null);
  };
  const byDate = useMemo(() => new Map(diary.entries.map((e) => [e.date, e])), [diary.entries]);

  if (!open) return null;

  const est = ask.estimate(mode, talk?.turns);
  const spent = (talk?.turns ?? []).reduce((n, t) => n + (t.usage?.yen ?? 0), 0);
  const back = (): void => (over ? setOver(null) : onClose());
  const modeButton = (m: AskMode, label: string): React.ReactNode => (
    <button type="button" aria-pressed={mode === m} onClick={() => setMode(m)} style={{ ...text, minHeight: 40, padding: "0 10px", fontSize: "0.8rem", color: mode === m ? ACCENT : TEXT_MUTED, fontWeight: mode === m ? 700 : 500 }}>
      {label}
    </button>
  );
  const title = page === "list" ? "前の質問" : talk ? `${slash(talk.turns[0].at)}` : "AIに聞く";

  return (
    <div role="dialog" aria-label={page === "list" ? "前の質問" : "AIに聞く"} style={{ position: "fixed", inset: 0, zIndex: 1010, background: BG_COLOR, display: "flex", flexDirection: "column", ...box }}>
      <div style={{ display: "flex", alignItems: "center", gap: 2, padding: "calc(4px + env(safe-area-inset-top)) 6px 4px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" aria-label="戻る" onClick={back} style={{ ...icon, fontSize: "1.5rem" }}>
          ‹
        </button>
        <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</h1>
        {(page === "list" || talk) && (
          <button type="button" onClick={() => show(null)} style={text}>
            新しく聞く
          </button>
        )}
        {page === "talk" && (
          <button type="button" aria-label="前の質問" onClick={() => (request.to === "list" ? setOver(null) : setOver("list"))} style={icon}>
            <PastIcon color={TEXT_SUB} />
          </button>
        )}
      </div>
      {/* minHeight: 0 がないと、縦並びの中で中身の高さに伸びてしまいスクロールできない */}
      {/* 一覧は、会話を上に開いている間も残す（戻ったときに、探した言葉とスクロールの位置がそのまま） */}
      {(request.to === "list" || over === "list") && (
        <div style={{ ...scroll, display: page === "list" ? "block" : "none" }}>
          <div style={sheet}>
            <AskList talks={talks} loading={saved.loading} onOpen={show} />
          </div>
        </div>
      )}
      {page === "talk" && (
        <div style={scroll}>
          <div style={sheet}>
            {!talk && !waiting && (
              <>
                <p style={{ margin: "4px 2px 18px", fontSize: "0.84rem", lineHeight: 1.8, color: TEXT_MUTED }}>日記・お金・読書・体のこと・家族・VISION。MYMEの記録から探して答える。手紙は、手紙のことを聞いたときだけ。</p>
                {saved.loading ? null : talks.length > 0 ? (
                  <section aria-label="最近の質問">
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <h2 style={{ flex: 1, margin: "0 2px", fontSize: "0.82rem", fontWeight: 600, color: TEXT_SUB }}>最近の質問</h2>
                      {talks.length > RECENT && (
                        <button type="button" onClick={() => (request.to === "list" ? setOver(null) : setOver("list"))} style={{ ...text, fontSize: "0.78rem" }}>
                          全部で{talks.length}件 ›
                        </button>
                      )}
                    </div>
                    {talks
                      .slice(-RECENT)
                      .reverse()
                      .map((t) => (
                        <TalkRow key={t.id} talk={t} month onOpen={() => setTalkId(t.id)} />
                      ))}
                  </section>
                ) : (
                  EXAMPLES.map(([x, m]) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => {
                        setQ(x);
                        setMode(m);
                      }}
                      style={{ display: "block", width: "100%", minHeight: 46, textAlign: "left", background: "transparent", border: "none", borderTop: `1px solid ${LINE}`, padding: "8px 2px", fontSize: "0.92rem", color: TEXT_SUB }}
                    >
                      {x}
                    </button>
                  ))
                )}
                {!saved.loading && (
                  <button
                    type="button"
                    onClick={() => {
                      (document.activeElement as HTMLElement | null)?.blur(); // キーボードをしまう
                      setExporting(true);
                    }}
                    style={{ ...text, display: "block", marginTop: 18, padding: "0 2px", fontSize: "0.82rem", color: TEXT_SUB }}
                  >
                    ファイルにして、ほかのAIに聞く ›
                  </button>
                )}
              </>
            )}
            {talk?.turns.map((t, i) => (
              <article key={t.id} ref={i === talk.turns.length - 1 && !waiting ? lastRef : undefined} style={{ padding: i ? "16px 0 14px" : "0 0 14px", borderTop: i ? `1px solid ${LINE}` : "none", scrollMarginTop: 8 }}>
                <AskTurn
                  turn={t}
                  head={[i > 0 && t.at !== talk.turns[i - 1].at && slash(t.at), t.mode === "deep" && "熟考"].filter(Boolean).join("・")}
                  diary={(d) => clip(byDate.get(d)?.text, 40)}
                  onPickDate={(d) => setViewing(byDate.get(d) ?? null)}
                  onChoose={i === talk.turns.length - 1 && !busy ? (c) => void run(c) : undefined}
                />
              </article>
            ))}
            {waiting && (
              <article ref={lastRef} aria-live="polite" style={{ padding: talk ? "16px 0" : 0, borderTop: talk ? `1px solid ${LINE}` : "none", scrollMarginTop: 8 }}>
                <Question text={waiting.q} />
                <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.8, color: TEXT_MUTED }}>{mode === "deep" ? "記録を突き合わせて、じっくり考えています…（1〜2分。閉じても続く）" : "記録を選んで、読んでいます…"}</p>
              </article>
            )}
            {talk && !waiting && (
              <button type="button" onClick={remove} style={{ ...text, display: "block", marginLeft: "auto", fontSize: "0.74rem", color: TEXT_MUTED }}>
                {talk.turns.length > 1 ? "この会話を消す" : "消す"}
              </button>
            )}
            {(error ?? ask.error) && <p style={errorTextStyle}>{error ?? ask.error}</p>}
          </div>
        </div>
      )}
      {page === "talk" && (
        <div style={{ width: "100%", maxWidth: 640, margin: "0 auto", padding: "6px 12px calc(6px + env(safe-area-inset-bottom))", boxSizing: "border-box" }}>
          {ask.keyLoaded && !ask.key ? (
            <p style={{ margin: "4px 4px 10px", fontSize: "0.84rem", lineHeight: 1.7, color: TEXT_SUB }}>
              聞くには、設定の「Gemini（AI）」でAPIキーを貼ってね。
              <button type="button" onClick={() => leave(() => onOpen("settings"))} style={{ ...chipStyle(false), color: ACCENT, marginLeft: 8 }}>
                設定を開く
              </button>
            </p>
          ) : (
            <>
              <AskInput value={q} placeholder={busy ? "答えを待っています" : talk ? "続けて聞く" : "聞きたいことを書く"} focus={!talk && !busy && saved.data !== undefined} can={ask.ready && !busy} onChange={setQ} onSend={() => void run(q)} />
              <div style={{ display: "flex", alignItems: "center" }}>
                {modeButton("normal", "ふつう")}
                {modeButton("deep", "熟考")}
                <span style={{ flex: 1, textAlign: "right", fontSize: "0.72rem", color: TEXT_MUTED, paddingRight: 6 }}>
                  {est === null ? (ask.error ? "" : "記録を読み込み中…") : `${talk ? "続き" : "1回"} 約${est}円${spent ? `・ここまで 約${yenText(spent)}円` : ""}`}
                </span>
              </div>
            </>
          )}
        </div>
      )}
      {exporting && <ExportPage onClose={() => setExporting(false)} zIndex={1020} />}
      {viewing && (
        <EntryView
          entry={viewing}
          backLabel="戻る"
          onClose={() => setViewing(null)}
          onOpenDay={() => {
            const date = viewing.date;
            setViewing(null);
            leave(() => {
              setHibiDate(date);
              onOpen("hibi");
            });
          }}
        />
      )}
    </div>
  );

  /** ここと、下に残っている検索を閉じる「戻る」が済んでから移る */
  function leave(go: () => void): void {
    onClose();
    closeSearch();
    setTimeout(go, 60);
  }
};

const AskHost: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const [request, setRequest] = useState<(AskOpen & { n: number }) | null>(null);
  const [born, setBorn] = useState(false); // 開くまでは何も読まない
  useEffect(
    () =>
      onAskOpen((o) => {
        setBorn(true);
        setRequest((cur) => ({ ...o, n: (cur?.n ?? 0) + 1 }));
      }),
    [],
  );
  const close = (): void => setRequest(null);
  useBackClose(request !== null, close);
  return born ? <AskRoom request={request} onClose={close} onOpen={onOpen} /> : null;
};

export default AskHost;
