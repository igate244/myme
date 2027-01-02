// src/components/JibunSection.tsx — 知る＝好きな〇〇を集める（2027-01-03 作り直し）
//
// 本人の声：「自己分析のところがどうしてもコレジャナイ感がずっと続いてる」「好きな〇〇というのはしっくりくる」→ 絵3枚から、いちばんが並ぶ形＋昔の好きが時期ごとに出る形の合わせ技。
// 作り：最初の画面は、種類ごとに「今のいちばん」が並ぶ（likes/Pages.tsx の LikesHome）。奥は page（種類・見つけた順・重なる言葉・種類を作る・前からの記録）、
// 「前からの記録」の中は box（質問の答え・価値観・真理・苦手・ひと言・インプット）。どちらもこの画面の中で切りかえ、戻るで1つずつ閉じる。
// 足す・直すのは likes/LikeSheet.tsx。中身と考え方は domain/likes.ts。前に書いたものは消さず、置き場所も変えていない。
// 戻し先：keep/before-likes（質問と4つの箱の形、v3.31）、keep/before-core-merge、keep/before-jibun-qa
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { BOXES, QUESTIONS, emptySelfQA, allLiked, prescribe, summarize, type BoxId, type SelfQA } from "../domain/selfQA";
import { chosenTop, usedWords, type LikeRow } from "../domain/likes";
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
import { takeNewIntent, type OpenFn } from "../navigation";
import { newId } from "../utils/id";
import SearchButton from "./search/SearchButton";
import SectionHeader from "./SectionHeader";
import Fab from "./Fab";
import { QuestionSheet, SummarySheet } from "./jibun/Sheets";
import { DislikesView, InputsView, QuestionCards, ReadingView, TruthsView, ValuesView } from "./jibun/Boxes";
import OldPage, { OLD_TITLES, type OldBox } from "./jibun/OldPage";
import LikeSheet from "./likes/LikeSheet";
import { FoundPage, KindPage, LikesHome, MakePage, WordPage } from "./likes/Pages";
import { useLikes } from "./likes/useLikes";
import FavoriteEditor from "./favorites/FavoriteEditor";
import { useFavorites } from "./favorites/common";
import QuoteEditor from "./strategy/QuoteEditor";
import { isTruth, isUnfound } from "./strategy/common";
import { useStrategyItems } from "./strategy/useStrategyItems";
import { useTruthSheets } from "./strategy/useTruthSheets";
import ReviewPage from "./jibun/ReviewPage";
import { useGeminiKey } from "./ai/useGeminiKey";
import { useToday } from "../hooks/useToday";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  cardStyle,
  errorTextStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
} from "./uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: 0, fontSize: "0.8rem" };

const EMPTY_QA = emptySelfQA();
const NO_INPUTS: DailyInputs = {};
const NO_BOOKS: ReadBook[] = [];

type Asking = { id: string; chain: boolean } | null;
/** 奥の画面 */
type Page = { type: "kind" | "word"; id: string } | { type: "all" | "make" | "old" };
/** 足す・直すシート */
type Liking = { row: LikeRow | null; kind: string; newKind?: string; title?: string } | null;

/** 真理図鑑などの「全部見る」から戻ったとき、見ていた所を開いておく */
let reopen: { page: Page | null; box: OldBox | null } | null = null;

const JibunSection: React.FC<{ onOpen: OpenFn; onBack: () => void }> = ({ onOpen, onBack }) => {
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
  const today = useToday();
  const likes = useLikes(qa.collection, favs.items, strategies.items, today);
  const [[page, box], setPlace] = useState<[Page | null, OldBox | null]>(() => {
    const r = reopen;
    reopen = null;
    return [r?.page ?? null, r?.box ?? null];
  });
  const setPage = (p: Page | null): void => setPlace([p, null]);
  const setBox = (b: OldBox | null): void => setPlace(([p]) => [b ? { type: "old" } : p, b]);
  const [favEditing, setFavEditing] = useState<{ item: FavoriteItem | null; feeling?: FavoriteFeeling } | null>(null);
  const [quoteEditing, setQuoteEditing] = useState<{ item: StrategyItem | null } | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [liking, setLiking] = useState<Liking>(null);
  const [editSummary, setEditSummary] = useState(false);
  // ToDoの「見直し」から来たら、読み込み後に見直しの画面を開く
  const [reviewing, setReviewing] = useState<"todo" | "manual" | null>(() => (takeNewIntent("coreReview") ? "todo" : null));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 戻るで手前から閉じるように、奥の画面 → 前からの記録の中身 → その上のシートの順に並べる
  useBackClose(page !== null, () => setPage(null));
  useBackClose(box !== null, () => setBox(null));
  // 奥へ進んだら上から。最初の画面に戻ったら、見ていた所から
  const homeY = useRef(0);
  const place = `${page?.type ?? ""}${page && "id" in page ? page.id : ""}/${box ?? ""}`;
  useLayoutEffect(() => {
    const y = page ? 0 : homeY.current;
    window.scrollTo(0, y);
    // 「戻る」のあと、ブラウザが自分の覚えている所へ動かすことがあるので、もう一度合わせる
    const again = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(again);
  }, [place]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (p: Page): void => {
    if (!page) homeY.current = window.scrollY;
    setPage(p);
  };
  const truths = useTruthSheets(strategies);
  useBackClose(favEditing !== null, () => setFavEditing(null));
  useBackClose(quoteEditing !== null, () => setQuoteEditing(null));

  /** ＋の「何を残す？」から：その場所を開いて、書くシートを出す */
  useEffect(() => {
    if (takeNewIntent("favorite")) setLiking({ row: null, kind: "" });
    if (takeNewIntent("truth")) {
      setBox("truths");
      truths.write();
    }
    if (takeNewIntent("quote")) {
      setPage({ type: "kind", id: "words" });
      setQuoteEditing({ item: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openAll = (tab: string): void => {
    reopen = { page, box };
    onOpen("jibun", tab);
  };

  const dislikes = useMemo(() => favs.items.filter((x) => x.feeling === "dislike"), [favs.items]);
  const named = useMemo(() => likes.rows.filter((r) => !r.quote), [likes.rows]);
  const words = useMemo(() => usedWords(likes.rows), [likes.rows]);
  const openLike = (row: LikeRow): void => setLiking({ row, kind: row.kind });
  /** AIに渡す・★をつけるときに読む用（くわしく書いた分も入った一覧）。これを保存しない */
  const readQa = useMemo<SelfQA>(() => ({ ...qa, collection: allLiked(named.filter((r) => !r.until).map((r) => ({ ...r, cat: r.kind, createdAt: r.at }))) }), [qa, named]);

  /** 検索で選んだもの：入っている箱を開いて、その1件を出す */
  useTarget(["question", "liked", "dislike", "truth", "quote", "values", "summary"], !live.loading && !favs.loading && !strategies.loading && !likes.loading, (t) => {
    if (t.type === "summary" || t.type === "values") setBox(t.type);
    else if (t.type === "question") {
      const q = QUESTIONS.find((x) => x.id === t.id);
      if (q) setBox(q.box);
      if (q) setAsking({ id: q.id, chain: false });
    } else if (t.type === "liked") {
      const row = likes.rows.find((r) => r.ids.includes(t.id));
      if (row) setPage({ type: "kind", id: row.kind });
      if (row) openLike(row);
    } else if (t.type === "dislike") {
      const item = dislikes.find((x) => x.id === t.id);
      setBox("dislikes");
      if (item) setFavEditing({ item });
    } else {
      const item = strategies.items.find((x) => x.id === t.id);
      if (t.type === "quote") {
        setPage({ type: "kind", id: "words" });
        if (item) setQuoteEditing({ item });
      } else {
        setBox("truths");
        if (item) truths.open(item);
      }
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
  const runSummary = (): Promise<void> => runAi("まとめています…", () => summarize(ask, readQa, today, statsText, likes.kinds));
  const runPrescribe = (): Promise<void> => runAi("考えています…", () => prescribe(ask, readQa, statsText, today, likes.kinds));

  const answeredAll = QUESTIONS.filter((q) => qa.answers[q.id]?.mine).length;
  const draftsAll = QUESTIONS.filter((q) => !qa.answers[q.id]?.mine && qa.answers[q.id]?.ai).length;
  const canSummarize = answeredAll + draftsAll + (qa.values.length ? 1 : 0) + (named.length ? 1 : 0) >= 3;
  const truthCount = strategies.items.filter((i) => isTruth(i) && !isUnfound(i)).length;
  const noKey = keyLoaded && !key;

  /** 次に答える質問（この箱の、まだ自分で答えていない・とばしていないもの） */
  const nextOpen = (b: BoxId, after?: string): string | undefined => {
    const qs = QUESTIONS.filter((q) => q.box === b);
    const start = after ? qs.findIndex((q) => q.id === after) + 1 : 0;
    return [...qs.slice(start), ...qs.slice(0, start)].find((q) => q.id !== after && !qa.answers[q.id]?.mine && !skipped.includes(q.id))?.id;
  };

  const kind = page?.type === "kind" ? (likes.kinds.find((k) => k.id === page.id) ?? null) : null;
  const title = box
    ? OLD_TITLES[box]
    : !page
      ? "知る"
      : page.type === "kind"
        ? `好きな${kind?.label ?? "もの"}`
        : { word: "重なる言葉", all: "見つけた順", make: "好きな〇〇を作る", old: "前からの記録" }[page.type];
  const header = (
    <SectionHeader
      title={title}
      onBack={box ? () => setBox(null) : page ? () => setPage(null) : onBack}
      backLabel={box ? "前からの記録" : page ? "知る" : "ホーム"}
      action={<span style={{ width: box ? 24 : 64, display: "flex", justifyContent: "flex-end" }}><SearchButton /></span>}
    />
  );

  /** 札を押したとき：名前を入れた状態で「足す」を開く */
  const addTitle = (cat: string, name: string): void => setLiking({ row: null, kind: cat, title: name });

  const summary = (
    <section style={cardStyle}>
      {qa.summary ? (
        <span style={{ display: "block", fontSize: "0.95rem", lineHeight: 1.8, color: TEXT_MAIN, whiteSpace: "pre-wrap", ...wrap }}>{qa.summary}</span>
      ) : (
        <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_SUB, lineHeight: 1.7 }}>質問の答えと好きなものから、AIが短い自己紹介をまとめる。自分で書いてもいい。</span>
      )}
      <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
        {!noKey && canSummarize && (
          <button type="button" disabled={!!busy} onClick={() => void runSummary()} style={linkBtn}>
            {qa.summary ? "まとめ直す" : "まとめる"} ›
          </button>
        )}
        <button type="button" onClick={() => setEditSummary(true)} style={{ ...linkBtn, color: TEXT_SUB }}>
          自分で書く・直す ›
        </button>
      </div>
      {qa.summaryDate && <span style={{ display: "block", fontSize: "0.68rem", color: TEXT_MUTED, marginTop: 6 }}>{qa.summaryMine ? "自分で書いた" : `${qa.summaryDate.replaceAll("-", "/")} にAIがまとめた`}</span>}
      {noKey && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7, margin: "10px 0 0" }}>AIのまとめを使うには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>}
    </section>
  );
  /** 今のシートを閉じる「戻る」が済んでから、次を開く */
  const swap = (open: () => void): void => {
    setLiking(null);
    setTimeout(open, 60);
  };
  const question = BOXES.find((b) => b.id === box)?.id ?? null;

  const askingQ = asking ? QUESTIONS.find((q) => q.id === asking.id) : undefined;
  const askingNext = askingQ && asking?.chain ? nextOpen(askingQ.box, askingQ.id) : undefined;
  const boxQs = askingQ ? QUESTIONS.filter((q) => q.box === askingQ.box) : [];

  return (
    <div style={outerStyle}>
      {header}
      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 150, minWidth: 0 }}>
          {(error ?? likes.error ?? favs.error ?? strategies.error) && <p role="alert" style={errorTextStyle}>{error ?? likes.error ?? favs.error ?? strategies.error}</p>}
          {busy && <p style={{ fontSize: "0.85rem", color: ACCENT, margin: "0 0 12px" }}>{busy}</p>}
          {live.error || likes.failed ? (
            <LoadError message="好きなものを読み込めなかった" onRetry={live.error ? live.retry : likes.retry} />
          ) : live.loading || likes.loading || favs.loading || strategies.loading ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : box ? (
            <>
              {box === "summary" && summary}
              {box === "values" && <ValuesView values={qa.values} onChange={(fn) => void change((cur) => ({ ...cur, values: fn(cur.values) }))} />}
              {box === "truths" && <TruthsView items={strategies.items} fieldsOf={truths.fieldsOf} onOpen={truths.open} onAdd={() => truths.write()} onAll={() => openAll("strategy")} />}
              {box === "dislikes" && <DislikesView list={dislikes} onOpen={(item) => setFavEditing({ item })} onAdd={() => setFavEditing({ item: null, feeling: "dislike" })} onAll={() => openAll("favorites")} />}
              {box === "inputs" && (
                <>
                  <InputsView qa={qa} collection={readQa.collection} stats={stats} canAsk={!noKey} busy={Boolean(busy)} onPrescribe={() => void runPrescribe()} onAdd={addTitle} />
                  {books.length > 0 && <ReadingView books={books} collection={readQa.collection} onAdd={addTitle} />}
                  {books.length === 0 && stats.days === 0 && <p style={{ fontSize: "0.88rem", color: TEXT_MUTED, lineHeight: 1.8 }}>まだ無い。設定で読書記録アプリとつなぐと、読み終えた本がここに並ぶ。</p>}
                </>
              )}
              {question && <QuestionCards qa={qa} box={question} first={nextOpen(question)} onAsk={(id, chain) => setAsking({ id, chain })} />}
            </>
          ) : page === null ? (
            <LikesHome
              likes={likes}
              today={today}
              onWrite={(b) => setLiking({ row: null, kind: b.kind ?? "", newKind: b.kind ? undefined : b.label })}
              onKind={(id) => go({ type: "kind", id })}
              onWord={(w) => go({ type: "word", id: w })}
              onAll={() => go({ type: "all" })}
              onMake={() => go({ type: "make" })}
              onOld={() => go({ type: "old" })}
            />
          ) : page.type === "kind" ? (
            kind && <KindPage kind={kind} likes={likes} today={today} onOpen={openLike} onWrite={() => setLiking({ row: null, kind: kind.id })} onQuotes={() => openAll("quotes")} onGone={() => setPage(null)} />
          ) : page.type === "word" ? (
            <WordPage word={page.id} likes={likes} onOpen={openLike} />
          ) : page.type === "all" ? (
            <FoundPage likes={likes} onOpen={openLike} />
          ) : page.type === "make" ? (
            <MakePage
              likes={likes}
              onHave={(id) => setPage({ type: "kind", id })}
              onMake={(label) => {
                const id = newId();
                void likes.makeKind(id, label).then((ok) => {
                  if (!ok) return;
                  setPage({ type: "kind", id });
                  setLiking({ row: null, kind: id });
                });
              }}
            />
          ) : (
            <OldPage
              qa={qa}
              truths={truthCount}
              dislikes={dislikes.length}
              onBox={setBox}
              onProfile={() => openAll("profile")}
              onReview={() => setReviewing("manual")}
              onLetters={() => openAll("legacy")}
            />
          )}
        </div>
      </div>

      {!box && page?.type !== "old" && page?.type !== "make" && <Fab label="好きなものを足す" onClick={() => setLiking({ row: null, kind: kind?.id ?? "" })} />}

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
      {liking && (
        <LikeSheet
          key={liking.row?.key ?? `new-${liking.kind}-${liking.newKind ?? ""}-${liking.title ?? ""}`}
          row={liking.row}
          kind={liking.kind}
          newKind={liking.newKind}
          title={liking.title}
          kinds={likes.kinds}
          words={words}
          topTitle={(id) => chosenTop(likes.rows.filter((r) => r.kind === id))?.title}
          today={today}
          saving={likes.saving}
          onAdd={likes.add}
          onSave={(input) => void likes.edit(liking.row!, input).then((ok) => ok && setLiking(null))}
          onEnd={() => void likes.end(liking.row!).then((ok) => ok && setLiking(null))}
          onAgain={() => void likes.again(liking.row!).then((ok) => ok && setLiking(null))}
          onDelete={
            liking.row?.item
              ? () => {
                  if (window.confirm(`「${liking.row!.title}」を消す？\n（離れただけなら「前に好きだった」で残せる）`)) void likes.remove(liking.row!).then((ok) => ok && setLiking(null));
                }
              : undefined
          }
          detail={
            liking.row?.fav
              ? { text: liking.row.fav.reason, label: "くわしく書いた分を開く", open: () => swap(() => setFavEditing({ item: liking.row!.fav! })) }
              : liking.row?.quote
                ? { text: [liking.row.quote.source, liking.row.quote.detail].filter(Boolean).join("　") || undefined, label: "言葉と出どころを直す", open: () => swap(() => setQuoteEditing({ item: liking.row!.quote! })) }
                : undefined
          }
          onClose={() => setLiking(null)}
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
