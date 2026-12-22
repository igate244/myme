// src/components/JibunSection.tsx — じぶん＝質問に答えていく自分の説明書（2026-12-20 夜に作り直し）
//
// 本人の声：「今の構成はよく分からない。好きとかに飛ぶけど正規の飛び方が分からない。親切じゃない」
//           「好きなアーティストとかを集めて、一覧で見れるところも欲しい」
// 作り：入口は1画面。一番上に「ひと言でいうと」、その下に4つの箱（好きなもの・考え方・強みと弱み・取扱説明書）と答えた数。
// 箱を押すとその箱の中（この画面の中で切りかえ、左上の「‹ CORE」か戻るで入口へ）。
//   * 好きなもの：コレクション（音楽・本漫画など種類ごとに名前を足すだけ、全部が一覧で見える）＋質問カード
//   * 考え方：価値観カード（大事な順に5つ）＋質問カード
//   * 強みと弱み・取扱説明書：質問カード
// 質問は1枚ずつ答える（保存して次へ）。空欄はAIが日記から下書き（押したときだけ）。中身は domain/selfQA.ts、保存は設定 selfQA。
// 前の形（自己分析・好きなもの・真理図鑑・名言、12-20 昼の selfBook）は消さずに残し、下の「前の記録」からだけ開く。
// 戻し先：keep/before-jibun-qa（昼の版）、keep/before-korekara-jibun（12-19 の版）
import React, { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import {
  BOXES,
  COLLECTION_CATS,
  QUESTIONS,
  VALUE_MAX,
  VALUE_WORDS,
  boxProgress,
  draftAnswers,
  emptySelfQA,
  favoritesToCollection,
  lowerValue,
  prescribe,
  raiseValue,
  summarize,
  toggleValue,
  type BoxId,
  type CollectionItem,
  type SelfQA,
} from "../domain/selfQA";
import type { FavoriteItem } from "../domain/models";
import { askGemini, GeminiError } from "../infrastructure/gemini";
import { fetchRatings, loadCachedRatings, type RatingMap } from "../infrastructure/bodyRemote";
import { inputStats, matchCollection, mergeReading, statsHint, type DailyInputs, type InputCount } from "../domain/dailyInput";
import { finishedByDate, readingHint, topRated, type ReadBook } from "../domain/readingLog";
import { useBackClose } from "../hooks/useBackClose";
import { setHibiDate, setNewIntent, takeNewIntent, type OpenFn } from "../navigation";
import { newId } from "../utils/id";
import WriteButton from "./WriteButton";
import { CollectionSheet, OldRecordsSheet, QuestionSheet, SummarySheet } from "./jibun/Sheets";
import ReviewPage from "./jibun/ReviewPage";
import SelfAskPage from "./jibun/SelfAskPage";
import { useGeminiKey } from "./ai/useGeminiKey";
import { todayString } from "./strategy/common";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardStyle,
  cardLabelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  backButtonStyle,
  errorTextStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  LINE,
  LINE_2,
  SURFACE,
} from "./uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const menuRow: React.CSSProperties = { display: "flex", alignItems: "center", width: "100%", justifyContent: "space-between", background: "transparent", border: "1px solid #2e2a23", borderRadius: 12, padding: "11px 14px", color: "#ece6da", fontSize: "0.9rem", textAlign: "left" };
const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: 0, fontSize: "0.8rem" };

type Asking = { id: string; chain: boolean } | null;
type Collecting = { cat: string; item: CollectionItem | null; initialTitle?: string } | null;

const JibunSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key, loaded: keyLoaded } = useGeminiKey();
  const [qa, setQa] = useState<SelfQA>(emptySelfQA);
  const [oldFavs, setOldFavs] = useState<FavoriteItem[]>([]);
  const [inputs, setInputs] = useState<DailyInputs>({});
  const [ratings, setRatings] = useState<RatingMap>(loadCachedRatings);
  const [books, setBooks] = useState<ReadBook[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [box, setBox] = useState<BoxId | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [collecting, setCollecting] = useState<Collecting>(null);
  const [editSummary, setEditSummary] = useState(false);
  const [oldRecords, setOldRecords] = useState(false);
  const [asking2, setAsking2] = useState(false);
  // ToDoの「COREの見直し」から来たら、読み込み後に見直しの画面を開く
  const [reviewing, setReviewing] = useState<"todo" | "manual" | null>(() => (takeNewIntent("coreReview") ? "todo" : null));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayString();
  useBackClose(box !== null, () => setBox(null));

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([store.getSelfQA(), store.getFavorites(user.uid), store.getDailyInputs().catch(() => ({}))])
      .then(([q, f, ins]) => {
        if (cancelled) return;
        setQa(q);
        setOldFavs(f);
        setInputs(ins);
      })
      .catch((e: unknown) => console.error(e))
      .finally(() => !cancelled && setLoaded(true));
    fetchRatings(user.uid).then((r) => !cancelled && setRatings(r), () => undefined);
    store.getReadingLog().then((r) => !cancelled && setBooks(r.books), () => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, store]);

  // 日々の「インプット」と、読書記録で読み終えたものを合わせて数える
  const stats = inputStats(mergeReading(inputs, finishedByDate(books)), ratings);
  const statsText = [statsHint(stats), readingHint(books)].filter(Boolean).join("\n");

  const save = (next: SelfQA): void => {
    setQa(next);
    store.saveSelfQA(next).then(
      () => setError(null),
      (e: unknown) => {
        console.error(e);
        setError("保存に失敗しました");
      },
    );
  };

  const ask = (parts: Parameters<typeof askGemini>[1], opts?: Parameters<typeof askGemini>[2]): Promise<string> => askGemini(key, parts, opts);
  const runAi = async (label: string, fn: () => Promise<SelfQA>): Promise<void> => {
    setBusy(label);
    setError(null);
    try {
      save(await fn());
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : e instanceof Error ? e.message : "うまくいかなかった");
    } finally {
      setBusy(null);
    }
  };
  const runDraft = (): Promise<void> => runAi("日記を読んで下書きしています…（1分くらい）", async () => draftAnswers(ask, await store.getDiary(), qa, today, 80000, statsText));
  const runSummary = (): Promise<void> => runAi("まとめています…", () => summarize(ask, qa, today, statsText));
  const runPrescribe = (): Promise<void> => runAi("考えています…", () => prescribe(ask, qa, statsText, today));

  const answeredAll = QUESTIONS.filter((q) => qa.answers[q.id]?.mine).length;
  const draftsAll = QUESTIONS.filter((q) => !qa.answers[q.id]?.mine && qa.answers[q.id]?.ai).length;
  const canSummarize = answeredAll + draftsAll + (qa.values.length ? 1 : 0) + (qa.collection.length ? 1 : 0) >= 3;
  const noKey = keyLoaded && !key;

  /** 次に答える質問（この箱の、まだ自分で答えていない・とばしていないもの） */
  const nextOpen = (b: BoxId, after?: string): string | undefined => {
    const qs = QUESTIONS.filter((q) => q.box === b);
    const start = after ? qs.findIndex((q) => q.id === after) + 1 : 0;
    return [...qs.slice(start), ...qs.slice(0, start)].find((q) => q.id !== after && !qa.answers[q.id]?.mine && !skipped.includes(q.id))?.id;
  };

  const header = (
    <div style={fixedHeaderStyle}>
      <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 6 }}>
        {box ? (
          <>
            <button type="button" onClick={() => setBox(null)} style={{ ...backButtonStyle, alignSelf: "flex-start" }}>
              ‹ CORE
            </button>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <h1 style={pageTitleStyle}>
                {BOXES.find((b) => b.id === box)?.icon} {BOXES.find((b) => b.id === box)?.label}
              </h1>
            </div>
          </>
        ) : (
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={pageTitleStyle}>CORE</h1>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>質問に答えていく自分の説明書</span>
          </div>
        )}
      </div>
    </div>
  );

  const questionCards = (b: BoxId): React.ReactNode => {
    const qs = QUESTIONS.filter((q) => q.box === b);
    const first = nextOpen(b);
    return (
      <section style={{ marginTop: 4 }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
          <span style={{ ...cardLabelStyle, marginBottom: 0 }}>質問</span>
          {first && (
            <button type="button" onClick={() => setAsking({ id: first, chain: true })} style={{ ...linkBtn, marginLeft: "auto" }}>
              まだのところを順に答える ›
            </button>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {qs.map((q) => {
            const a = qa.answers[q.id];
            const text = a?.mine ?? a?.ai;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setAsking({ id: q.id, chain: false })}
                style={{ width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px", color: TEXT_MAIN }}
              >
                <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED }}>{q.text}</span>
                {text ? (
                  <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.6, color: a?.mine ? TEXT_MAIN : TEXT_SUB, ...wrap }}>
                    {text}
                    {!a?.mine && <span style={{ marginLeft: 6, fontSize: "0.64rem", color: ACCENT, whiteSpace: "nowrap" }}>AIの下書き</span>}
                  </span>
                ) : (
                  <span style={{ display: "block", fontSize: "0.82rem", color: LINE_2 }}>タップして答える</span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  const collectionView = (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>好きなものの一覧</span>
      {qa.collection.length === 0 && oldFavs.some((f) => f.feeling === "like") && (
        <section style={{ ...cardStyle, padding: "10px 12px" }}>
          <span style={{ fontSize: "0.84rem", color: TEXT_SUB }}>前の「好きなもの」に書いた {oldFavs.filter((f) => f.feeling === "like").length}件を、この一覧に入れられる。</span>
          <button type="button" onClick={() => save({ ...qa, collection: favoritesToCollection(oldFavs, qa.collection, newId, Date.now()) })} style={{ ...secondaryButtonStyle, marginTop: 8 }}>
            前の好きなものを入れる
          </button>
        </section>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {COLLECTION_CATS.map((c) => {
          const items = qa.collection.filter((x) => x.cat === c.id).sort((a, b) => a.createdAt - b.createdAt);
          return (
            <div key={c.id} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "1rem" }}>{c.icon}</span>
                <span style={{ fontSize: "0.88rem", color: TEXT_MAIN, fontWeight: 700 }}>{c.label}</span>
                <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>{items.length || ""}</span>
                <button type="button" onClick={() => setCollecting({ cat: c.id, item: null })} style={{ ...linkBtn, marginLeft: "auto", fontSize: "0.85rem", padding: "2px 4px" }}>
                  ＋ 足す
                </button>
              </div>
              {items.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setCollecting({ cat: c.id, item: it })}
                      style={{ fontSize: "0.82rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap }}
                    >
                      {it.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  /** インプットの記録（日々の1行と調子から。好きなもの一覧にあるものは★、ないものは押すと一覧に足せる） */
  const inputChips = (list: InputCount[]): React.ReactNode => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {list.map((x) => {
        const liked = matchCollection(x.title, qa.collection).length > 0;
        return (
          <button
            key={x.title}
            type="button"
            disabled={liked}
            onClick={() => setCollecting({ cat: "other", item: null, initialTitle: x.title })}
            style={{ fontSize: "0.8rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${liked ? ACCENT + "88" : LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap }}
          >
            {liked && <span style={{ color: ACCENT }}>★</span>}
            {x.title}
            <span style={{ color: TEXT_MUTED, fontSize: "0.7rem", marginLeft: 4 }}>{x.count}</span>
          </button>
        );
      })}
    </div>
  );
  const inputsView = (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>インプットの記録（日記の画面の1行から）</span>
      {stats.days === 0 ? (
        <p style={{ margin: 0, fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
          日記の画面の「インプット」に、読んだ・聴いた・観たものを書いていくと、ここに集まる。調子と並べて、落ちた日に手に取ったものも見えてくる。
        </p>
      ) : (
        <div style={{ ...cardStyle, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
          {stats.low.length > 0 && (
            <div>
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>調子がいまいちの日に手に取ったもの</span>
              {inputChips(stats.low)}
            </div>
          )}
          <div>
            <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>よく出てくるもの（{stats.days}日分）</span>
            {inputChips(stats.all)}
          </div>
          <span style={{ fontSize: "0.68rem", color: TEXT_MUTED }}>★は好きなものの一覧にあるもの。ほかは押すと一覧に足せる。</span>
          {!noKey && (
            <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
              {qa.prescription && (
                <>
                  <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>
                    調子が落ちたときに効きそうなもの{qa.prescriptionDate ? `（${qa.prescriptionDate.replaceAll("-", "/")}）` : ""}
                  </span>
                  <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_MAIN, lineHeight: 1.8, whiteSpace: "pre-wrap", ...wrap }}>{qa.prescription}</span>
                </>
              )}
              <button type="button" disabled={!!busy} onClick={() => void runPrescribe()} style={{ ...linkBtn, marginTop: 6 }}>
                {qa.prescription ? "もう一度考えてもらう" : "調子が落ちたときに効きそうなものを聞く（1円未満）"} ›
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );

  /** 読書記録アプリから取り込んだ本・漫画（評価の高い順）。押すと好きなものの一覧に足せる */
  const readingView = books.length > 0 && (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>読書記録から（評価の高い順）</span>
      <div style={{ ...cardStyle, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
        {(["book", "comic"] as const).map((kind) => {
          const list = topRated(books, kind, 12);
          if (list.length === 0) return null;
          return (
            <div key={kind}>
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>{kind === "book" ? "本" : "漫画"}</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {list.map((b) => {
                  const liked = matchCollection(b.title, qa.collection).length > 0;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={liked}
                      onClick={() => setCollecting({ cat: "books", item: null, initialTitle: b.title })}
                      style={{ fontSize: "0.8rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${liked ? ACCENT + "88" : LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap }}
                    >
                      {liked && <span style={{ color: ACCENT }}>★</span>}
                      {b.title}
                      {b.score !== undefined && <span style={{ color: TEXT_MUTED, fontSize: "0.7rem", marginLeft: 4 }}>{b.score}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <span style={{ fontSize: "0.68rem", color: TEXT_MUTED }}>
          {books.length}作品を取り込み済み。★は好きなものの一覧にあるもの。ほかは押すと足せる。読み終えた日は日記の画面にも出る。
        </span>
      </div>
    </section>
  );

  const valuesView = (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>大事にしている価値観（大事な順に{VALUE_MAX}個まで）</span>
      {qa.values.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 }}>
          {qa.values.map((v, i) => (
            <div key={v} style={{ display: "flex", alignItems: "center", gap: 10, background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 10, padding: "7px 12px" }}>
              <span style={{ color: ACCENT, fontWeight: 700, width: 20, fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
              <span style={{ flex: 1, color: TEXT_MAIN, fontSize: "0.95rem" }}>{v}</span>
              <button
                type="button"
                disabled={i === 0}
                onClick={() => save({ ...qa, values: raiseValue(qa.values, v) })}
                aria-label={`${v}を上へ`}
                style={{ ...linkBtn, color: i === 0 ? LINE_2 : TEXT_SUB, fontSize: "0.95rem", padding: "2px 8px" }}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === qa.values.length - 1}
                onClick={() => save({ ...qa, values: lowerValue(qa.values, v) })}
                aria-label={`${v}を下へ`}
                style={{ ...linkBtn, color: i === qa.values.length - 1 ? LINE_2 : TEXT_SUB, fontSize: "0.95rem", padding: "2px 8px" }}
              >
                ↓
              </button>
              <button type="button" onClick={() => save({ ...qa, values: toggleValue(qa.values, v) })} aria-label={`${v}を外す`} style={{ ...linkBtn, color: TEXT_MUTED, fontSize: "0.9rem", padding: "0 4px" }}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {VALUE_WORDS.filter((w) => !qa.values.includes(w)).map((w) => (
          <button
            key={w}
            type="button"
            disabled={qa.values.length >= VALUE_MAX}
            onClick={() => save({ ...qa, values: toggleValue(qa.values, w) })}
            style={{ fontSize: "0.8rem", color: qa.values.length >= VALUE_MAX ? LINE_2 : TEXT_SUB, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "4px 11px" }}
          >
            {w}
          </button>
        ))}
      </div>
      <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginTop: 6 }}>押した順に並ぶ。↑↓で順番を入れかえ、×で外す。</span>
    </section>
  );

  const entry = (
    <>
      <section style={{ ...cardStyle, borderColor: `${ACCENT}55` }}>
        <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 6 }}>ひと言でいうと</span>
        {qa.summary ? (
          <span style={{ display: "block", fontSize: "0.95rem", lineHeight: 1.8, color: TEXT_MAIN, whiteSpace: "pre-wrap", ...wrap }}>{qa.summary}</span>
        ) : (
          <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_SUB, lineHeight: 1.7 }}>
            下の箱の質問に答えていくと、ここにAIが自己紹介をまとめる。パッと聞かれたらここを見る。
          </span>
        )}
        <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
          {!noKey && canSummarize && (
            <button type="button" disabled={!!busy} onClick={() => void runSummary()} style={linkBtn}>
              {qa.summary ? "答えからまとめ直す" : "答えからまとめる"} ›
            </button>
          )}
          <button type="button" onClick={() => setEditSummary(true)} style={{ ...linkBtn, color: TEXT_SUB }}>
            自分で書く・直す ›
          </button>
        </div>
        {qa.summaryDate && <span style={{ display: "block", fontSize: "0.68rem", color: TEXT_MUTED, marginTop: 6 }}>{qa.summaryMine ? "自分で書いた" : `${qa.summaryDate.replaceAll("-", "/")} にAIがまとめた`}</span>}
      </section>

      <button
        type="button"
        onClick={() => setAsking2(true)}
        style={{ ...cardStyle, width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12, color: TEXT_MAIN, borderColor: `${ACCENT}33` }}
      >
        <span style={{ fontSize: "1.3rem" }}>💬</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: "0.95rem", fontWeight: 700 }}>自分についてAIに聞く</span>
          <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.6 }}>日記・読書・好きなもの・年表…全部の記録から答える。熟考モードあり</span>
        </span>
        <span style={{ color: TEXT_MUTED }}>›</span>
      </button>

      {/* 見直し：今の答えを下地に直して、日付つきで残す（誕生日の前の日にToDoでお知らせ。いつでも押せる） */}
      <button
        type="button"
        onClick={() => setReviewing("manual")}
        style={{ ...cardStyle, width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12, color: TEXT_MAIN }}
      >
        <span style={{ fontSize: "1.3rem" }}>🔁</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: "0.95rem", fontWeight: 700 }}>見直して残す</span>
          <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.6 }}>
            今の答えを下地に、変わったところだけ直して残す。
            {qa.history && qa.history.length > 0 ? `前回 ${qa.history[qa.history.length - 1].date.replaceAll("-", "/")}・${qa.history.length}回分` : "まだ残していない"}
          </span>
        </span>
        <span style={{ color: TEXT_MUTED }}>›</span>
      </button>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {BOXES.map((b) => {
          const p = boxProgress(qa, b.id);
          const extra = b.id === "likes" ? `一覧 ${qa.collection.length}件` : b.id === "thinking" ? `価値観 ${qa.values.length}/${VALUE_MAX}` : null;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setBox(b.id)}
              style={{ textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 12px 10px", color: TEXT_MAIN, display: "flex", flexDirection: "column", gap: 4, minHeight: 118 }}
            >
              <span style={{ fontSize: "1.3rem" }}>{b.icon}</span>
              <span style={{ fontSize: "0.95rem", fontWeight: 700 }}>{b.label}</span>
              <span style={{ fontSize: "0.7rem", color: TEXT_MUTED, lineHeight: 1.5 }}>{b.lead}</span>
              <span style={{ marginTop: "auto", fontSize: "0.72rem", color: p.answered === p.total ? ACCENT : TEXT_SUB }}>
                答えた {p.answered}/{p.total}
                {extra ? `・${extra}` : ""}
              </span>
            </button>
          );
        })}
      </div>

      {!noKey && draftsAll + answeredAll < QUESTIONS.length && (
        <section style={{ ...cardStyle, marginTop: 14, padding: "12px 14px" }}>
          <span style={{ fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.7 }}>
            空いている質問は、AIが日記から「たぶんこう？」と下書きできる。下書きを見て直すだけで埋まっていく。
          </span>
          <button type="button" disabled={!!busy} onClick={() => void runDraft()} style={{ ...primaryButtonStyle, marginTop: 10 }}>
            日記から下書きしてもらう（20円くらい）
          </button>
        </section>
      )}
      {noKey && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7, marginTop: 14 }}>AIの下書き・まとめを使うには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>}

      <button type="button" onClick={() => onOpen("jibun", "legacy")} style={{ ...menuRow, marginTop: 18 }}>
        <span>未来への手紙</span>
        <span style={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>一覧 ›</span>
      </button>
      <button type="button" onClick={() => setOldRecords(true)} style={{ ...linkBtn, color: TEXT_MUTED, marginTop: 18, fontSize: "0.76rem", display: "block" }}>
        前の記録（消さずに残してある） ›
      </button>
    </>
  );

  const askingQ = asking ? QUESTIONS.find((q) => q.id === asking.id) : undefined;
  const askingNext = askingQ && asking?.chain ? nextOpen(askingQ.box, askingQ.id) : undefined;
  const boxQs = askingQ ? QUESTIONS.filter((q) => q.box === askingQ.box) : [];

  return (
    <div style={outerStyle}>
      {header}
      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 150, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {busy && <p style={{ fontSize: "0.85rem", color: ACCENT, margin: "0 0 12px" }}>{busy}</p>}
          {!loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : box === null ? (
            entry
          ) : (
            <>
              {box === "likes" && collectionView}
              {box === "likes" && inputsView}
              {box === "likes" && readingView}
              {box === "thinking" && valuesView}
              {questionCards(box)}
            </>
          )}
        </div>
      </div>

      <WriteButton
        onPick={(c) => {
          setNewIntent(c.intent);
          onOpen(c.view, c.tab);
        }}
      />

      {reviewing && loaded && (
        <ReviewPage
          qa={qa}
          today={today}
          fromTodo={reviewing === "todo"}
          onSave={(next) => {
            save(next);
            setReviewing(null);
          }}
          onClose={() => setReviewing(null)}
        />
      )}
      {askingQ && (
        <QuestionSheet
          question={askingQ}
          answer={qa.answers[askingQ.id]}
          position={`${BOXES.find((b) => b.id === askingQ.box)?.label}　${boxQs.findIndex((q) => q.id === askingQ.id) + 1}/${boxQs.length}`}
          hasNext={Boolean(askingNext)}
          onSave={(mine, goNext) => {
            const prev = qa.answers[askingQ.id] ?? {};
            const answers = { ...qa.answers };
            if (mine || prev.ai) answers[askingQ.id] = { ...prev, mine };
            else delete answers[askingQ.id];
            save({ ...qa, answers });
            setAsking(goNext && askingNext ? { id: askingNext, chain: true } : null);
          }}
          onSkip={() => {
            setSkipped((s) => [...s, askingQ.id]);
            setAsking(askingNext ? { id: askingNext, chain: true } : null);
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {collecting && (
        <CollectionSheet
          // 開いたまま別の種類の「＋足す」を押したとき、中身ごと切りかわるように（前は最初の種類のままで反応しないように見えた：2026-12-20 夜）
          key={`${collecting.cat}-${collecting.item?.id ?? "new"}-${collecting.initialTitle ?? ""}`}
          cat={collecting.cat}
          item={collecting.item}
          initialTitle={collecting.initialTitle}
          onAdd={(title, note, cat) => {
            save({ ...qa, collection: [...qa.collection, { id: newId(), cat, title, note, createdAt: Date.now() }] });
            if (collecting.initialTitle !== undefined) setCollecting(null);
          }}
          onSave={(it) => {
            save({ ...qa, collection: qa.collection.map((x) => (x.id === it.id ? it : x)) });
            setCollecting(null);
          }}
          onDelete={(id) => {
            save({ ...qa, collection: qa.collection.filter((x) => x.id !== id) });
            setCollecting(null);
          }}
          onClose={() => setCollecting(null)}
        />
      )}
      {editSummary && (
        <SummarySheet
          value={qa.summary}
          onSave={(v) => {
            save({ ...qa, summary: v, summaryMine: Boolean(v), summaryDate: v ? today : undefined });
            setEditSummary(false);
          }}
          onClose={() => setEditSummary(false)}
        />
      )}
      {asking2 && (
        <SelfAskPage
          onClose={() => setAsking2(false)}
          onPickDate={(d) => {
            setAsking2(false);
            setHibiDate(d);
            onOpen("hibi");
          }}
        />
      )}
      {oldRecords && (
        <OldRecordsSheet
          onPick={(tab) => {
            setOldRecords(false);
            onOpen("jibun", tab);
          }}
          onClose={() => setOldRecords(false)}
        />
      )}
    </div>
  );
};

export default JibunSection;
