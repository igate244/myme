// src/components/JibunSection.tsx — じぶん＝自分の説明書（2026-12-20 作り直し）
//
// ねらい（本人の言葉）：パッと聞かれたとき「自分は何が好きか・音楽なら・考え方なら」を言葉にできるように。
// テーマごとに「一言で言うと」をひと目で読める形にした。3つの見方：
//   * 説明書：テーマ別の一言（自分の言葉。まだ無いテーマはAIの下書きを薄く出す）
//   * AIが見た自分：AIが日記から読んだ一言・性格・考え方（押したときだけ読む。ひと月に1回くらいが目安）
//   * ズレ：自分の一言とAIの一言を並べて、AIがひとこと
// 今までの自己分析・好きなもの・真理図鑑・名言はそのまま残して、テーマの中に「前に書いたこと」として出す。
// 前の形（12-19版）は keep/before-korekara-jibun ブランチ。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { compareSelf, emptySelfBook, readSelf, themeText, DEFAULT_THEMES, type SelfBook, type SelfTheme } from "../domain/selfBook";
import type { FavoriteGenre, FavoriteItem, StrategyItem, UserProfile } from "../domain/models";
import { askGemini, GeminiError } from "../infrastructure/gemini";
import { setHibiDate, setNewIntent, type OpenFn } from "../navigation";
import WriteButton from "./WriteButton";
import ThemeEditor, { type Related } from "./jibun/ThemeEditor";
import { useGeminiKey } from "./ai/useGeminiKey";
import { isTruth, isUnfound, pickOfTheDay, truthLead, truthText, todayString } from "./strategy/common";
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
  menuButtonStyle,
  errorTextStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  LINE,
  SURFACE,
  SECTION_COLORS,
} from "./uiStyles";

type View = "book" | "ai" | "gap";
const VIEWS: Array<{ id: View; label: string }> = [
  { id: "book", label: "説明書" },
  { id: "ai", label: "AIが見た自分" },
  { id: "gap", label: "ズレ" },
];

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

/** 好きなもののジャンル → テーマ */
const GENRE_THEME: Record<string, string> = { artist: "music", manga: "books", anime: "screen", movie: "screen", comedian: "screen" };
/** 自己分析の項目 → テーマ */
const PROFILE_THEME: Array<{ key: keyof UserProfile; label: string; theme: string }> = [
  { key: "fuel", label: "燃料（喜び）", theme: "values" },
  { key: "rules", label: "矜持（怒り）", theme: "values" },
  { key: "envy", label: "渇望（嫉妬）", theme: "values" },
  { key: "deep", label: "本音", theme: "values" },
  { key: "strengths", label: "強み", theme: "thinking" },
  { key: "weaknesses", label: "弱み", theme: "thinking" },
  { key: "mindDecision", label: "判断ロジック", theme: "thinking" },
  { key: "mindLearning", label: "学習スタイル", theme: "thinking" },
  { key: "socialStyle", label: "対人・交流", theme: "people" },
];

const daysSince = (date: string, today: string): number =>
  Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${date}T00:00:00`).getTime()) / 86400000);

const JibunSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key, loaded: keyLoaded } = useGeminiKey();
  const [view, setView] = useState<View>("book");
  const [book, setBook] = useState<SelfBook>(emptySelfBook);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [genres, setGenres] = useState<FavoriteGenre[]>([]);
  const [strategies, setStrategies] = useState<StrategyItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<SelfTheme | "summary" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayString();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([store.getSelfBook(), store.getUserProfile(user.uid), store.getFavorites(user.uid), store.getFavoriteGenres(), store.getStrategies(user.uid)])
      .then(([b, p, f, g, s]) => {
        if (cancelled) return;
        setBook(b);
        setProfile(p);
        setFavorites(f);
        setGenres(g);
        setStrategies(s);
      })
      .catch((e: unknown) => console.error(e))
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [user, store]);

  const save = async (next: SelfBook): Promise<void> => {
    setBook(next);
    try {
      await store.saveSelfBook(next);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("保存に失敗しました");
    }
  };

  /** テーマの下に出す「前に書いたこと」 */
  const relatedOf = (themeId: string | null): Related[] => {
    if (themeId === null) return [];
    const out: Related[] = [];
    const genreLabel = (id: string): string => genres.find((g) => g.id === id)?.label ?? "";
    const favs = favorites
      .filter((f) => (themeId === "dislike" ? f.feeling === "dislike" : f.feeling === "like" && (GENRE_THEME[f.genreId] ?? (themeId === "hobby" && !GENRE_THEME[f.genreId] ? "hobby" : "")) === themeId))
      .sort((a, b) => b.level - a.level)
      .slice(0, 12);
    if (favs.length > 0 || ["music", "books", "screen", "dislike"].includes(themeId))
      out.push({
        label: themeId === "dislike" ? "好きなもの（苦手）に書いたもの" : "好きなものに書いたもの",
        items: favs.map((f) => (themeId === "hobby" && genreLabel(f.genreId) ? `${f.title}（${genreLabel(f.genreId)}）` : f.title)),
        open: { text: "好きなものをひらく", onClick: () => onOpen("jibun", "favorites") },
      });
    const prof = PROFILE_THEME.filter((p) => p.theme === themeId && typeof profile?.[p.key] === "string" && String(profile[p.key]).trim());
    if (prof.length > 0 || ["values", "thinking", "people"].includes(themeId))
      out.push({
        label: "自己分析に書いたこと",
        items: prof.map((p) => `${p.label}：${String(profile![p.key])}`),
        open: { text: "自己分析をひらく", onClick: () => onOpen("jibun", "profile") },
      });
    if (themeId === "thinking") {
      const truths = strategies.filter((i) => isTruth(i) && !isUnfound(i) && i.pinned).slice(0, 5);
      out.push({ label: "真理図鑑でピン留めしたもの", items: truths.map((t) => truthText(t)), open: { text: "真理図鑑をひらく", onClick: () => onOpen("jibun", "strategy") } });
    }
    return out;
  };

  const ask = (parts: Parameters<typeof askGemini>[1], opts?: Parameters<typeof askGemini>[2]): Promise<string> => askGemini(key, parts, opts);

  const runRead = async (): Promise<void> => {
    setBusy("日記を読んでいます…（1分くらい）");
    setError(null);
    try {
      const entries = await store.getDiary();
      await save(await readSelf(ask, entries, book, today));
      setView("ai");
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : e instanceof Error ? e.message : "うまく読めなかった");
    } finally {
      setBusy(null);
    }
  };

  const runGap = async (): Promise<void> => {
    setBusy("比べています…");
    setError(null);
    try {
      await save(await compareSelf(ask, book, today));
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : e instanceof Error ? e.message : "うまく比べられなかった");
    } finally {
      setBusy(null);
    }
  };

  const truths = useMemo(() => strategies.filter((i) => isTruth(i) && !isUnfound(i)), [strategies]);
  const todays = useMemo(() => pickOfTheDay([...truths].sort((a, b) => a.id.localeCompare(b.id)), today), [truths, today]);
  const summary = book.mineSummary ? { text: book.mineSummary, draft: false } : { text: book.aiSummary, draft: Boolean(book.aiSummary) };
  const pairs = book.themes.filter((t) => t.mine && t.ai);
  const readAgo = book.aiDate ? daysSince(book.aiDate, today) : null;
  const isDefault = (id: string): boolean => DEFAULT_THEMES.some((t) => t.id === id);

  const openDate = (date: string): void => {
    setHibiDate(date);
    onOpen("hibi");
  };

  const noKey = keyLoaded && !key;
  const keyNote = <p style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>AIに読んでもらうには、設定の「Gemini（AI）」でAPIキーを貼ってね。</p>;

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1 style={pageTitleStyle}>じぶん</h1>
            <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>自分の説明書</span>
          </div>
          <div style={{ display: "flex", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 999, padding: 3 }}>
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                style={{
                  flex: 1,
                  border: "none",
                  borderRadius: 999,
                  padding: "7px 0",
                  fontSize: "0.82rem",
                  fontWeight: view === v.id ? 700 : 400,
                  background: view === v.id ? ACCENT : "transparent",
                  color: view === v.id ? "#1d1b16" : TEXT_SUB,
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 90, minWidth: 0 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
          {busy && <p style={{ fontSize: "0.85rem", color: ACCENT, margin: "0 0 12px" }}>{busy}</p>}
          {!loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : view === "book" ? (
            <>
              <button type="button" onClick={() => setEditing("summary")} style={{ ...cardStyle, width: "100%", textAlign: "left", color: TEXT_MAIN, borderColor: ACCENT + "55" }}>
                <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 6 }}>一言で言うと、自分は</span>
                {summary.text ? (
                  <span style={{ display: "block", fontSize: "1.08rem", fontWeight: 700, lineHeight: 1.6, color: summary.draft ? TEXT_SUB : TEXT_MAIN, ...wrap }}>{summary.text}</span>
                ) : (
                  <span style={{ display: "block", fontSize: "0.9rem", color: TEXT_MUTED }}>タップして書く。AIに日記から下書きしてもらうこともできる。</span>
                )}
                {summary.draft && <span style={{ display: "inline-block", marginTop: 6, fontSize: "0.68rem", color: ACCENT }}>AIの下書き・タップで自分の言葉に</span>}
              </button>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {book.themes.map((t) => {
                  const tt = themeText(t);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setEditing(t)}
                      style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px", color: TEXT_MAIN }}
                    >
                      <span style={{ fontSize: "1.3rem", lineHeight: 1.2, width: 28, textAlign: "center", flexShrink: 0 }}>{t.icon}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>{t.label}</span>
                        {tt.text ? (
                          <span style={{ display: "block", fontSize: "0.95rem", lineHeight: 1.6, color: tt.draft ? TEXT_SUB : TEXT_MAIN, ...wrap }}>
                            {tt.text}
                            {tt.draft && <span style={{ marginLeft: 6, fontSize: "0.66rem", color: ACCENT, whiteSpace: "nowrap" }}>AIの下書き</span>}
                          </span>
                        ) : (
                          <span style={{ display: "block", fontSize: "0.85rem", color: TEXT_MUTED }}>まだ。タップして一言</span>
                        )}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setEditing({ id: `t${Date.now().toString(36)}`, label: "", icon: "・" });
                  }}
                  style={{ ...secondaryButtonStyle, marginTop: 4 }}
                >
                  ＋ テーマを足す
                </button>
              </div>

              {!book.aiDate && !noKey && (
                <section style={{ ...cardStyle, marginTop: 16 }}>
                  <span style={{ fontSize: "0.88rem", color: TEXT_SUB, lineHeight: 1.7 }}>空いているテーマは、AIに日記から下書きしてもらえる。下書きを見て、自分の言葉に直していく形。</span>
                  <button type="button" onClick={() => void runRead()} disabled={!!busy} style={{ ...primaryButtonStyle, marginTop: 10 }}>
                    日記から下書きしてもらう（20円くらい）
                  </button>
                </section>
              )}

              <div style={{ marginTop: 22 }}>
                <span style={cardLabelStyle}>前に書いたもの（そのまま残してある）</span>
                {[
                  { text: "好きなもの", tab: "favorites" },
                  { text: "自己分析", tab: "profile" },
                  { text: `真理図鑑（${truths.length}）`, tab: "strategy" },
                  { text: "名言", tab: "quotes" },
                ].map((m) => (
                  <button key={m.tab} type="button" onClick={() => onOpen("jibun", m.tab)} style={menuButtonStyle}>
                    <span>{m.text}</span>
                    <span style={{ color: TEXT_MUTED }}>›</span>
                  </button>
                ))}
              </div>

              {todays && (
                <section style={{ ...cardStyle, marginTop: 16, borderLeft: `3px solid ${SECTION_COLORS.strategy}` }}>
                  <span style={{ ...cardLabelStyle, color: SECTION_COLORS.strategy }}>今日の真理</span>
                  {truthLead(todays) && <span style={{ display: "block", fontSize: "0.8rem", color: TEXT_MUTED }}>{truthLead(todays)}</span>}
                  <span style={{ display: "block", fontSize: "0.98rem", fontWeight: 700, lineHeight: 1.7, ...wrap }}>{truthText(todays)}</span>
                </section>
              )}
            </>
          ) : view === "ai" ? (
            noKey ? (
              keyNote
            ) : (
              <>
                <section style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
                  <span style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>
                    {book.aiDate
                      ? `${book.aiDate.replaceAll("-", "/")} に、日記${book.aiRange?.count ?? ""}件（${book.aiRange?.from.slice(0, 4)}〜${book.aiRange?.to.slice(0, 4)}年）から読んだ。${readAgo !== null && readAgo >= 30 ? "ひと月たったので、読み直しどき。" : ""}`
                      : "まだ読んでいない。日記から、自分がどう見えるかをAIがまとめる。"}
                  </span>
                  <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>新しい日記を厚めに、昔の日記からも満遍なく抜き出して読む。1回20円くらい。体調や家族・友だちのことは書かないようにしてある。</span>
                  <button type="button" onClick={() => void runRead()} disabled={!!busy} style={book.aiDate && (readAgo ?? 0) < 30 ? secondaryButtonStyle : primaryButtonStyle}>
                    {book.aiDate ? "日記から読み直す" : "日記から読んでもらう"}
                  </button>
                </section>

                {book.aiSummary && (
                  <section style={{ ...cardStyle, borderColor: ACCENT + "55" }}>
                    <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 6 }}>一言で言うと</span>
                    <span style={{ display: "block", fontSize: "1.05rem", fontWeight: 700, lineHeight: 1.7, ...wrap }}>{book.aiSummary}</span>
                  </section>
                )}

                {book.traits.length > 0 && (
                  <>
                    <span style={cardLabelStyle}>性格・考え方</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
                      {book.traits.map((t) => (
                        <section key={t.title} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px" }}>
                          <span style={{ display: "block", fontSize: "0.95rem", fontWeight: 700, color: TEXT_MAIN }}>{t.title}</span>
                          <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_SUB, lineHeight: 1.7, marginTop: 2, ...wrap }}>{t.text}</span>
                          {t.dates.length > 0 && (
                            <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                              {t.dates.map((d) => (
                                <button key={d} type="button" onClick={() => openDate(d)} style={{ background: "transparent", border: "none", padding: 0, color: ACCENT, fontSize: "0.74rem" }}>
                                  {d.replaceAll("-", "/")} の日記 ›
                                </button>
                              ))}
                            </div>
                          )}
                        </section>
                      ))}
                    </div>
                  </>
                )}

                {book.themes.some((t) => t.ai) && (
                  <>
                    <span style={cardLabelStyle}>テーマ別</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {book.themes
                        .filter((t) => t.ai)
                        .map((t) => (
                          <div key={t.id} style={{ display: "flex", gap: 10, fontSize: "0.88rem", lineHeight: 1.6, padding: "6px 0", borderBottom: `1px solid ${LINE}` }}>
                            <span style={{ width: 24, textAlign: "center", flexShrink: 0 }}>{t.icon}</span>
                            <span style={{ flex: 1, minWidth: 0, ...wrap }}>
                              <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>{t.label}</span>
                              {t.ai}
                              {t.aiExamples && t.aiExamples.length > 0 && <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED }}>{t.aiExamples.join("・")}</span>}
                            </span>
                          </div>
                        ))}
                    </div>
                  </>
                )}
              </>
            )
          ) : noKey ? (
            keyNote
          ) : (
            <>
              <section style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>
                  {pairs.length === 0
                    ? "自分の一言とAIの一言がそろったテーマで、ズレを見てもらえる。まず説明書で自分の一言を書いて、AIにも日記から読んでもらおう。"
                    : `自分とAIの両方があるテーマ：${pairs.length}個。日記は送らずに、一言どうしを比べるだけ（1円もかからない）。`}
                </span>
                {pairs.length > 0 && (
                  <button type="button" onClick={() => void runGap()} disabled={!!busy} style={primaryButtonStyle}>
                    {book.gapDate ? "もう一度見てもらう" : "ズレを見てもらう"}
                  </button>
                )}
              </section>

              {book.gapComment && (
                <section style={{ ...cardStyle, borderColor: ACCENT + "55" }}>
                  <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 6 }}>AIのひとこと{book.gapDate ? `（${book.gapDate.replaceAll("-", "/")}）` : ""}</span>
                  <span style={{ display: "block", fontSize: "0.95rem", lineHeight: 1.8, ...wrap }}>{book.gapComment}</span>
                </section>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {pairs.map((t) => (
                  <section key={t.id} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 14, padding: "12px 14px" }}>
                    <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, marginBottom: 6 }}>
                      {t.icon} {t.label}
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 10px", fontSize: "0.88rem", lineHeight: 1.6 }}>
                      <span style={{ color: TEXT_MUTED, fontSize: "0.72rem", paddingTop: 2 }}>自分</span>
                      <span style={{ color: TEXT_MAIN, ...wrap }}>{t.mine}</span>
                      <span style={{ color: TEXT_MUTED, fontSize: "0.72rem", paddingTop: 2 }}>AI</span>
                      <span style={{ color: TEXT_SUB, ...wrap }}>{t.ai}</span>
                    </div>
                    {t.gap && <p style={{ margin: "8px 0 0", fontSize: "0.85rem", color: ACCENT, lineHeight: 1.7, ...wrap }}>→ {t.gap}</p>}
                  </section>
                ))}
              </div>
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

      {editing && (
        <ThemeEditor
          theme={editing === "summary" ? null : editing}
          summary={editing === "summary" ? { mine: book.mineSummary, ai: book.aiSummary } : undefined}
          related={relatedOf(editing === "summary" ? null : editing.id)}
          isCustom={editing !== "summary" && !isDefault(editing.id)}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "summary" && !isDefault(editing.id) && book.themes.some((t) => t.id === editing.id)
              ? () => {
                  void save({ ...book, themes: book.themes.filter((t) => t.id !== editing.id) });
                  setEditing(null);
                }
              : undefined
          }
          onSave={(v) => {
            if (editing === "summary") void save({ ...book, mineSummary: v.mine });
            else if (!book.themes.some((t) => t.id === editing.id)) {
              if (v.label) void save({ ...book, themes: [...book.themes, { ...editing, label: v.label, icon: v.icon ?? "・", mine: v.mine }] });
            } else
              void save({
                ...book,
                themes: book.themes.map((t) =>
                  t.id === editing.id ? { ...t, mine: v.mine, label: v.label ?? t.label, icon: v.icon ?? t.icon, gap: v.mine === t.mine ? t.gap : undefined } : t,
                ),
              });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
};

export default JibunSection;
