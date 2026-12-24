// src/components/JibunSection.tsx — じぶん＝質問に答えていく自分の説明書（2026-12-20 夜に作り直し）
//
// 本人の声：「今の構成はよく分からない。好きとかに飛ぶけど正規の飛び方が分からない。親切じゃない」
//           「好きなアーティストとかを集めて、一覧で見れるところも欲しい」
// 作り：入口は1画面。一番上に「ひと言でいうと」、その下に4つの箱（好きなもの・考え方・強みと弱み・取扱説明書）と答えた数。
// 箱を押すとその箱の中（この画面の中で切りかえ、左上の「‹ CORE」か戻るで入口へ）。
//   * 好きなもの：コレクション（音楽・本漫画など種類ごとに名前を足すだけ、全部が一覧で見える）＋質問カード
//   * 考え方：価値観カード（大事な順に5つ）＋質問カード
//   * 強みと弱み・取扱説明書：質問カード
// 質問は1枚ずつ答える（保存して次へ）。中身は domain/selfQA.ts、保存は設定 selfQA。
// 理由や度合いまで書いた「好き・苦手」、見つけた真理、刺さった言葉も箱の中に一緒に出す（2026-12-25、本人の選択）。
//   記録はそれぞれの置き場所のまま（favorites・strategies）で、ここでは並べて見せるだけ。並べかえ・しぼり込みは「全部見る」の画面で。
// 戻し先：keep/before-core-merge（この形の前）、keep/before-jibun-qa（12-20 昼の版）
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import {
  BOXES,
  QUESTIONS,
  boxProgress,
  emptySelfQA,
  allLiked,
  likedRows,
  prescribe,
  summarize,
  type BoxId,
  type CollectionItem,
  type LikedRow,
  type SelfQA,
} from "../domain/selfQA";
import type { FavoriteFeeling, FavoriteItem, StrategyItem } from "../domain/models";
import { usedPoints } from "../domain/favorites";
import { dailyInputsQ, readingLogQ, selfQAQ } from "../store/queries";
import { useLive, useLiveOr } from "../store/useLive";
import LoadError from "./LoadError";
import { askGemini, GeminiError } from "../infrastructure/gemini";
import { fetchRatings, loadCachedRatings, type RatingMap } from "../infrastructure/bodyRemote";
import { inputStats, mergeReading, statsHint, type DailyInputs } from "../domain/dailyInput";
import { finishedByDate, readingHint, type ReadBook } from "../domain/readingLog";
import { useBackClose } from "../hooks/useBackClose";
import { useTarget } from "../hooks/useTarget";
import { setHibiDate, setNewIntent, takeNewIntent, type NewIntent, type OpenFn } from "../navigation";
import { newId } from "../utils/id";
import SearchButton from "./search/SearchButton";
import WriteButton from "./WriteButton";
import { CollectionSheet, QuestionSheet, SummarySheet } from "./jibun/Sheets";
import { CollectionView, DislikesView, InputsView, QuestionCards, QuotesView, ReadingView, TruthsView, ValuesView } from "./jibun/Boxes";
import FavoriteEditor from "./favorites/FavoriteEditor";
import { useFavorites } from "./favorites/common";
import QuoteEditor from "./strategy/QuoteEditor";
import { isTruth, isUnfound } from "./strategy/common";
import { useStrategyItems } from "./strategy/useStrategyItems";
import { useTruthSheets } from "./strategy/useTruthSheets";
import ReviewPage from "./jibun/ReviewPage";
import SelfAskPage from "./jibun/SelfAskPage";
import { useGeminiKey } from "./ai/useGeminiKey";
import { getTodayString } from "../utils/dateUtils";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardStyle,
  backButtonStyle,
  errorTextStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  LINE,
  SURFACE,
} from "./uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const menuRow: React.CSSProperties = { display: "flex", alignItems: "center", width: "100%", justifyContent: "space-between", background: "transparent", border: "1px solid #2e2a23", borderRadius: 12, padding: "11px 14px", color: "#ece6da", fontSize: "0.9rem", textAlign: "left" };
const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: 0, fontSize: "0.8rem" };

const EMPTY_QA = emptySelfQA();
const NO_INPUTS: DailyInputs = {};
const NO_BOOKS: ReadBook[] = [];

type Asking = { id: string; chain: boolean } | null;
type Collecting = { cat: string; item: CollectionItem | null; initialTitle?: string; fav?: FavoriteItem } | null;

let reopenBox: BoxId | null = null;

const JibunSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key, loaded: keyLoaded } = useGeminiKey();
  const live = useLive(selfQAQ);
  const qa = live.data ?? EMPTY_QA;
  const favs = useFavorites();
  const strategies = useStrategyItems();
  const inputs = useLiveOr(dailyInputsQ, NO_INPUTS);
  const books = useLive(readingLogQ).data?.books ?? NO_BOOKS;
  const [ratings, setRatings] = useState<RatingMap>(loadCachedRatings);
  const [box, setBox] = useState<BoxId | null>(() => {
    const b = reopenBox; // 「全部見る」の画面から戻ったら、見ていた箱を開いておく
    reopenBox = null;
    return b;
  });
  const [favEditing, setFavEditing] = useState<{ item: FavoriteItem | null; feeling?: FavoriteFeeling } | null>(null);
  const [quoteEditing, setQuoteEditing] = useState<{ item: StrategyItem | null } | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [collecting, setCollecting] = useState<Collecting>(null);
  const [editSummary, setEditSummary] = useState(false);
  const [asking2, setAsking2] = useState(false);
  // ToDoの「COREの見直し」から来たら、読み込み後に見直しの画面を開く
  const [reviewing, setReviewing] = useState<"todo" | "manual" | null>(() => (takeNewIntent("coreReview") ? "todo" : null));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = getTodayString();
  // 戻るで手前から閉じるように、箱 → その上のシートの順に並べる
  useBackClose(box !== null, () => setBox(null));
  const truths = useTruthSheets(strategies);
  useBackClose(favEditing !== null, () => setFavEditing(null));
  useBackClose(quoteEditing !== null, () => setQuoteEditing(null));

  /** ＋の「何を残す？」から：その箱を開いて、書くシートを出す */
  const write = (intent: NewIntent): boolean => {
    if (intent === "favorite") {
      setBox("likes");
      setFavEditing({ item: null });
    } else if (intent === "truth" || intent === "quote") {
      setBox("thinking");
      if (intent === "truth") truths.write();
      else setQuoteEditing({ item: null });
    } else return false;
    return true;
  };
  useEffect(() => {
    for (const i of ["favorite", "truth", "quote"] as const) if (takeNewIntent(i)) write(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openAll = (tab: string): void => {
    reopenBox = box;
    onOpen("jibun", tab);
  };

  const liked = useMemo(() => likedRows(qa.collection, favs.items), [qa.collection, favs.items]);
  const openLiked = (r: LikedRow): void => (r.item ? setCollecting({ cat: r.cat, item: r.item, fav: r.fav }) : setFavEditing({ item: r.fav ?? null }));
  const dislikes = useMemo(() => favs.items.filter((x) => x.feeling === "dislike"), [favs.items]);
  /** AIに渡す・★をつけるときに読む用（くわしく書いた分も入った一覧）。これを保存しない */
  const readQa = useMemo<SelfQA>(() => ({ ...qa, collection: allLiked(liked) }), [qa, liked]);

  /** 検索で選んだもの：入っている箱を開いて、その1件を出す */
  useTarget(["question", "liked", "dislike", "truth", "quote", "values", "summary"], !live.loading && !favs.loading && !strategies.loading, (t) => {
    if (t.type === "summary") setBox(null);
    else if (t.type === "values") setBox("thinking");
    else if (t.type === "question") {
      const q = QUESTIONS.find((x) => x.id === t.id);
      if (q) setBox(q.box);
      if (q) setAsking({ id: q.id, chain: false });
    } else if (t.type === "liked") {
      const row = liked.find((r) => r.key === t.id);
      setBox("likes");
      if (row) openLiked(row);
    } else if (t.type === "dislike") {
      const item = dislikes.find((x) => x.id === t.id);
      setBox("likes");
      if (item) setFavEditing({ item });
    } else {
      const item = strategies.items.find((x) => x.id === t.id);
      setBox("thinking");
      if (item && t.type === "quote") setQuoteEditing({ item });
      else if (item) truths.open(item);
    }
  });

  useEffect(() => {
    if (user) fetchRatings(user.uid).then(setRatings, () => undefined);
  }, [user]);

  // 日々の「インプット」と、読書記録で読み終えたものを合わせて数える
  const stats = inputStats(mergeReading(inputs, finishedByDate(books)), ratings);
  const statsText = [statsHint(stats), readingHint(books)].filter(Boolean).join("\n");

  /** 今の中身に対して直す（AIが考えている間に自分で直した分を、古い中身で上書きしない） */
  const change = (fn: (qa: SelfQA) => SelfQA): Promise<void> =>
    store.changeSelfQA(fn).then(
      () => setError(null),
      (e: unknown) => {
        console.error(e);
        setError("保存できなかった。電波のいい所でもう一度やってみて");
      },
    );

  const ask = (parts: Parameters<typeof askGemini>[1], opts?: Parameters<typeof askGemini>[2]): Promise<string> => askGemini(key, parts, opts);
  const runAi = async (label: string, fn: () => Promise<Partial<SelfQA>>): Promise<void> => {
    setBusy(label);
    setError(null);
    try {
      const part = await fn();
      await change((cur) => ({ ...cur, ...part }));
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : e instanceof Error ? e.message : "うまくいかなかった");
    } finally {
      setBusy(null);
    }
  };
  const runSummary = (): Promise<void> => runAi("まとめています…", () => summarize(ask, readQa, today, statsText));
  const runPrescribe = (): Promise<void> => runAi("考えています…", () => prescribe(ask, readQa, statsText, today));

  const answeredAll = QUESTIONS.filter((q) => qa.answers[q.id]?.mine).length;
  const draftsAll = QUESTIONS.filter((q) => !qa.answers[q.id]?.mine && qa.answers[q.id]?.ai).length;
  const canSummarize = answeredAll + draftsAll + (qa.values.length ? 1 : 0) + (liked.length ? 1 : 0) >= 3;
  const truthCount = strategies.items.filter((i) => isTruth(i) && !isUnfound(i)).length;
  const quoteCount = strategies.items.filter((i) => i.kind === "quote").length;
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
            <h1 style={{ ...pageTitleStyle, whiteSpace: "nowrap", flexShrink: 0 }}>CORE</h1>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>質問に答えていく自分の説明書</span>
            <SearchButton style={{ marginLeft: "auto" }} />
          </div>
        )}
      </div>
    </div>
  );

  /** 札を押したとき：名前を入れた状態で「足す」を開く */
  const addTitle = (cat: string, title: string): void => setCollecting({ cat, item: null, initialTitle: title });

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
          const extra = b.id === "likes" ? `一覧 ${liked.length}件` : b.id === "thinking" ? `真理 ${truthCount}・言葉 ${quoteCount}` : null;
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

      {noKey && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7, marginTop: 14 }}>AIのまとめを使うには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>}

      <button type="button" onClick={() => onOpen("jibun", "legacy")} style={{ ...menuRow, marginTop: 18 }}>
        <span>未来への手紙</span>
        <span style={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>一覧 ›</span>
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
          {(error ?? favs.error ?? strategies.error) && <p style={errorTextStyle}>{error ?? favs.error ?? strategies.error}</p>}
          {busy && <p style={{ fontSize: "0.85rem", color: ACCENT, margin: "0 0 12px" }}>{busy}</p>}
          {live.error ? (
            <LoadError message="COREを読み込めなかった" onRetry={live.retry} />
          ) : live.loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : box === null ? (
            entry
          ) : (
            <>
              {box === "likes" && (
                <>
                  <CollectionView
                    rows={liked}
                    onAdd={(cat) => setCollecting({ cat, item: null })}
                    onOpen={openLiked}
                  />
                  <DislikesView list={dislikes} onOpen={(item) => setFavEditing({ item })} onAdd={() => setFavEditing({ item: null, feeling: "dislike" })} onAll={() => openAll("favorites")} />
                  <InputsView qa={qa} collection={readQa.collection} stats={stats} canAsk={!noKey} busy={Boolean(busy)} onPrescribe={() => void runPrescribe()} onAdd={addTitle} />
                  {books.length > 0 && <ReadingView books={books} collection={readQa.collection} onAdd={addTitle} />}
                </>
              )}
              {box === "thinking" && <ValuesView values={qa.values} onChange={(fn) => void change((cur) => ({ ...cur, values: fn(cur.values) }))} />}
              {box === "thinking" && (
                <>
                  <TruthsView items={strategies.items} fieldsOf={truths.fieldsOf} onOpen={truths.open} onAdd={() => truths.write()} onAll={() => openAll("strategy")} />
                  <QuotesView items={strategies.items} onOpen={(item) => setQuoteEditing({ item })} onAdd={() => setQuoteEditing({ item: null })} onAll={() => openAll("quotes")} />
                </>
              )}
              {box === "strengths" && (
                <button type="button" onClick={() => openAll("profile")} style={{ ...menuRow, marginBottom: 14 }}>
                  <span>自己分析（表と本音・喜び・こだわり）</span>
                  <span style={{ color: TEXT_MUTED }}>›</span>
                </button>
              )}
              <QuestionCards qa={qa} box={box} first={nextOpen(box)} onAsk={(id, chain) => setAsking({ id, chain })} />
            </>
          )}
        </div>
      </div>

      <WriteButton
        onPick={(c) => {
          if (write(c.intent)) return;
          setNewIntent(c.intent);
          onOpen(c.view, c.tab);
        }}
      />

      {reviewing && live.data && (
        <ReviewPage
          qa={qa}
          today={today}
          fromTodo={reviewing === "todo"}
          onSave={(review) => {
            void change(review);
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
            const id = askingQ.id;
            void change((cur) => {
              const prev = cur.answers[id] ?? {};
              const answers = { ...cur.answers };
              if (mine || prev.ai) answers[id] = { ...prev, mine };
              else delete answers[id];
              return { ...cur, answers };
            });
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
          detail={
            collecting.fav && {
              reason: collecting.fav.reason,
              open: () => {
                const item = collecting.fav!;
                setCollecting(null);
                // 今のシートを閉じる「戻る」が済んでから開く
                setTimeout(() => setFavEditing({ item }), 60);
              },
            }
          }
          onAdd={(title, note, cat) => {
            const one: CollectionItem = { id: newId(), cat, title, note, createdAt: Date.now() };
            void change((cur) => ({ ...cur, collection: [...cur.collection, one] }));
            if (collecting.initialTitle !== undefined) setCollecting(null);
          }}
          onSave={(it) => {
            void change((cur) => ({ ...cur, collection: cur.collection.map((x) => (x.id === it.id ? it : x)) }));
            setCollecting(null);
          }}
          onDelete={(id) => {
            void change((cur) => ({ ...cur, collection: cur.collection.filter((x) => x.id !== id) }));
            setCollecting(null);
          }}
          onClose={() => setCollecting(null)}
        />
      )}
      {editSummary && (
        <SummarySheet
          value={qa.summary}
          onSave={(v) => {
            void change((cur) => ({ ...cur, summary: v, summaryMine: Boolean(v), summaryDate: v ? today : undefined }));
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
      {truths.node}
      {favEditing && (
        <FavoriteEditor
          item={favEditing.item}
          genres={favs.genres}
          initialFeeling={favEditing.feeling}
          suggestions={usedPoints(favs.items)}
          saving={favs.saving}
          onSave={(input) => void favs.save(favEditing.item?.id ?? null, input).then((ok) => ok && setFavEditing(null))}
          onDelete={favEditing.item ? () => void favs.remove(favEditing.item!.id).then((ok) => ok && setFavEditing(null)) : undefined}
          onClose={() => setFavEditing(null)}
        />
      )}
      {quoteEditing && (
        <QuoteEditor
          item={quoteEditing.item}
          saving={strategies.saving}
          onSave={(input) => void strategies.save(quoteEditing.item?.id ?? null, input).then((ok) => ok && setQuoteEditing(null))}
          onDelete={quoteEditing.item ? () => void strategies.remove(quoteEditing.item!.id).then((ok) => ok && setQuoteEditing(null)) : undefined}
          onClose={() => setQuoteEditing(null)}
        />
      )}
    </div>
  );
};

export default JibunSection;
