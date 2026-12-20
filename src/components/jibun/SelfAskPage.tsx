// src/components/jibun/SelfAskPage.tsx — 自分についてAIに聞く（じぶんタブから開く1ページ、2026-12-20 夜）
// MYME の全部の記録（じぶん・読書記録・インプット・調子とからだ・年表・これから・ToDo・日記）をもとに答える。
// ふつう／熟考を選べて、押す前に費用の目安を出す。最近の5問は端末に控える。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { dayNote } from "../../domain/dailyInput";
import type { DiaryIndex } from "../../domain/diaryIndex";
import type { DiaryEntry } from "../../domain/models";
import { finishedByDate } from "../../domain/readingLog";
import { askSelf, buildSelfContext, estimateSelfAsk, type SelfAnswer, type SelfData } from "../../domain/selfAsk";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { fetchBodyDays, fetchRatings, loadCachedRatings } from "../../infrastructure/bodyRemote";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { useGeminiKey } from "../ai/useGeminiKey";
import { useGeminiWords } from "../ai/useGeminiWords";
import RichText from "../ai/RichText";
import { todayString } from "../strategy/common";
import { BG_COLOR, textareaStyle, primaryButtonStyle, errorTextStyle, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

const HISTORY_KEY = "myme.selfAsk";
type Saved = { q: string; at: string } & SelfAnswer;

const EXAMPLES = [
  "どんな本が好き？",
  "自分の強みと弱みを、記録から教えて",
  "調子が落ちるのはどんなとき？",
  "この10年で考え方はどう変わった？",
  "自分が一番幸せそうだったのはいつ？",
  "家族と過ごす時間で大事にしていることは？",
];

const loadHistory = (): Saved[] => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as Saved[];
  } catch {
    return [];
  }
};

const SelfAskPage: React.FC<{ onClose: () => void; onPickDate: (date: string) => void }> = ({ onClose, onPickDate }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
  const [data, setData] = useState<{ self: SelfData; entries: DiaryEntry[]; idx: DiaryIndex } | null>(null);
  const [mode, setMode] = useState<"normal" | "deep">("normal");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Saved[]>(loadHistory);
  const today = todayString();

  useEffect(() => {
    if (!user) return;
    let alive = true;
    void (async () => {
      const safe = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);
      const [profile, qa, rl, inputs, ratings, body, todos, buckets, letters, lifeLogs, strategies, family, entries, idx] = await Promise.all([
        safe(store.getUserProfile(user.uid), null),
        store.getSelfQA(),
        safe(store.getReadingLog(), { books: [] }),
        safe(store.getDailyInputs(), {}),
        safe(fetchRatings(user.uid), loadCachedRatings()),
        safe(fetchBodyDays(user.uid, 120), []),
        safe(store.getTodos(), []),
        safe(store.getBucketList(user.uid), []),
        safe(store.getLegacies(user.uid), []),
        safe(store.getLifeLogs(user.uid), []),
        safe(store.getStrategies(user.uid), []),
        safe(store.getFamilyMembers(), []),
        safe(store.getDiary(), []),
        safe(store.getDiaryIndex(), {}),
      ]);
      if (!alive) return;
      setData({
        self: { today, profile, qa, books: rl.books, readingByDate: finishedByDate(rl.books), inputs, ratings, body, todos, buckets, letters, lifeLogs, strategies, family },
        entries,
        idx,
      });
    })().catch((e: unknown) => {
      console.error(e);
      setError("記録を読み込めなかった");
    });
    return () => {
      alive = false;
    };
  }, [user, store, today]);

  const context = useMemo(() => (data ? buildSelfContext(data.self, { deep: mode === "deep" }) : ""), [data, mode]);
  const est = data ? estimateSelfAsk(context.length, data.entries, data.idx, mode) : null;

  const run = async (question: string): Promise<void> => {
    if (!data || !question.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const notes: Record<string, string> = {};
      const { inputs, ratings, readingByDate } = data.self;
      for (const d of new Set([...Object.keys(inputs), ...Object.keys(ratings), ...Object.keys(readingByDate)])) {
        const n = dayNote(d, inputs, ratings, readingByDate);
        if (n) notes[d] = n;
      }
      const res = await askSelf(
        (parts, opts) => askGemini(key, parts, opts),
        { question: question.trim(), context, entries: data.entries, idx: data.idx, notes, today, words },
        mode,
      );
      const next = [{ q: question.trim(), at: today, ...res }, ...history].slice(0, 5);
      setHistory(next);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* 控えられなくても答えは出る */
      }
      setQ("");
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "うまく答えられなかった");
    } finally {
      setBusy(false);
    }
  };

  const chip = (on: boolean): React.CSSProperties => ({
    flex: 1,
    padding: "8px 0",
    borderRadius: 10,
    border: `1px solid ${on ? ACCENT : LINE_2}`,
    background: on ? `${ACCENT}22` : "transparent",
    color: on ? ACCENT : TEXT_SUB,
    fontSize: "0.84rem",
    fontWeight: on ? 700 : 400,
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column", ...box }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "calc(10px + env(safe-area-inset-top)) 14px 10px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} aria-label="閉じる" style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.2rem", padding: "4px 8px" }}>
          ✕
        </button>
        <span style={{ fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN }}>自分についてAIに聞く</span>
      </div>
      {/* minHeight: 0 がないと、縦並びの中で中身の高さに伸びてしまいスクロールできなかった（2026-12-20 夜） */}
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", padding: "14px 16px calc(40px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 12 }}>
        <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
          じぶんの答え・好きなもの・読書記録・インプット・調子とからだ・年表・これから・ToDo・日記を全部読んで答える。
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={() => setMode("normal")} style={chip(mode === "normal")}>
            ふつう
          </button>
          <button type="button" onClick={() => setMode("deep")} style={chip(mode === "deep")}>
            熟考（細かく深く）
          </button>
        </div>
        <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>
          {!data
            ? "記録を読み込んでいます…"
            : mode === "deep"
              ? `上位のAIがじっくり考える。1回 約${est?.yen}円・1〜2分かかることも`
              : `要点を短く。1回 約${est?.yen}円`}
        </span>
        <textarea value={q} onChange={(e) => setQ(e.target.value)} rows={3} placeholder="例：どんな本が好き？" style={{ ...textareaStyle, minHeight: 80 }} />
        <button type="button" disabled={!data || busy || !q.trim() || !key} onClick={() => void run(q)} style={primaryButtonStyle}>
          {busy ? (mode === "deep" ? "じっくり考えています…" : "考えています…") : `聞く（約${est?.yen ?? "-"}円）`}
        </button>
        {!key && <span style={{ fontSize: "0.78rem", color: TEXT_SUB }}>設定の「Gemini（AI）」でAPIキーを貼ると使える。</span>}
        {error && <p style={errorTextStyle}>{error}</p>}
        {history.length === 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {EXAMPLES.map((x) => (
              <button key={x} type="button" onClick={() => setQ(x)} style={{ fontSize: "0.78rem", color: TEXT_SUB, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "4px 11px" }}>
                {x}
              </button>
            ))}
          </div>
        )}
        {history.map((h, i) => (
          <section key={`${h.at}-${i}`} style={{ flexShrink: 0, background: SURFACE, border: `1px solid ${i === 0 ? ACCENT + "55" : LINE}`, borderRadius: 14, padding: "12px 14px" }}>
            <span style={{ display: "block", fontSize: "0.78rem", color: TEXT_MUTED, marginBottom: 6 }}>
              {h.q}
              <span style={{ marginLeft: 8 }}>{h.mode === "deep" ? "熟考" : "ふつう"}・{h.at.replaceAll("-", "/")}</span>
            </span>
            <RichText text={h.answer} />
            {h.dates.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
                {h.dates.slice(0, 12).map((d) => (
                  <button key={d} type="button" onClick={() => onPickDate(d)} style={{ background: "transparent", border: "none", padding: 0, color: ACCENT, fontSize: "0.76rem" }}>
                    {d.replaceAll("-", "/")} ›
                  </button>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};

export default SelfAskPage;
