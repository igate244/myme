// src/components/jibun/SelfAskPage.tsx — 自分についてAIに聞く（じぶんタブから開く1ページ、2026-12-20 夜）
// MYME の全部の記録（じぶん・読書記録・インプット・調子とからだ・年表・VISION・ToDo・日記）をもとに答える。
// ふつう／熟考を選べて、押す前に費用の目安を出す。答えの下に実際の費用。
// 質問と答えは全部 Firestore（users/{uid}/selfAsk）に残し、日付と質問で畳んで並べる（v2.25）。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import {
  bucketListQ, dailyInputsQ, diaryIndexQ, diaryQ, familyMembersQ, legaciesQ, lifeLogsQ, peopleQ, profileQ, readingLogQ, selfAskQ, selfQAQ, strategiesQ, todosQ,
} from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { dayNote } from "../../domain/dailyInput";
import type { DiaryIndex } from "../../domain/diaryIndex";
import type { DiaryEntry } from "../../domain/models";
import { finishedByDate } from "../../domain/readingLog";
import { askSelf, buildSelfContext, estimateSelfAsk, normalizeSelfAskRecord, type SelfAskRecord, type SelfData } from "../../domain/selfAsk";
import { askGemini, GeminiError, trackUsage } from "../../infrastructure/gemini";
import { fetchBodyDays, fetchRatings, loadCachedRatings } from "../../infrastructure/bodyRemote";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { useGeminiKey } from "../ai/useGeminiKey";
import { useGeminiWords } from "../ai/useGeminiWords";
import RichText from "../ai/RichText";
import { getTodayString } from "../../utils/dateUtils";
import { BG_COLOR, textareaStyle, primaryButtonStyle, errorTextStyle, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

/** v2.24 までは端末に最近5問だけ控えていた（新しい順）。初回にFirestoreへ移す */
const OLD_HISTORY_KEY = "myme.selfAsk";

const EXAMPLES = [
  "どんな本が好き？",
  "自分の強みと弱みを、記録から教えて",
  "調子が落ちるのはどんなとき？",
  "この10年で考え方はどう変わった？",
  "自分が一番幸せそうだったのはいつ？",
  "家族と過ごす時間で大事にしていることは？",
];

const aiBubble: React.CSSProperties = {
  background: SURFACE,
  border: `1px solid ${LINE}`,
  borderRadius: "4px 16px 16px 16px",
  padding: "10px 13px",
};

const AiIcon: React.FC = () => (
  <span
    aria-hidden="true"
    style={{
      width: 30,
      height: 30,
      borderRadius: 999,
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: `${ACCENT}26`,
      border: `1px solid ${ACCENT}66`,
      color: ACCENT,
      fontSize: "0.9rem",
    }}
  >
    ✦
  </span>
);

const NO_HISTORY: SelfAskRecord[] = [];

const UserBubble: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ display: "flex", justifyContent: "flex-end", flexShrink: 0 }}>
    <div
      style={{
        maxWidth: "82%",
        background: `${ACCENT}2b`,
        border: `1px solid ${ACCENT}55`,
        borderRadius: "16px 4px 16px 16px",
        padding: "8px 12px",
        fontSize: "0.9rem",
        color: TEXT_MAIN,
        lineHeight: 1.7,
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </div>
  </div>
);

const yenText = (y: number): string => (y < 1 ? y.toFixed(1) : String(Math.round(y)));
const shortDate = (d: string): string => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

const SelfAskPage: React.FC<{
  onClose: () => void;
  onPickDate: (date: string) => void;
}> = ({ onClose, onPickDate }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const { key } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
  const [data, setData] = useState<{
    self: SelfData;
    entries: DiaryEntry[];
    idx: DiaryIndex;
  } | null>(null);
  const [mode, setMode] = useState<"normal" | "deep">("normal");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = useLiveOr(selfAskQ, NO_HISTORY);
  // 保存できなかった答え（お金をかけて出したものなので、閉じるまでは見えるように残す）
  const [unsaved, setUnsaved] = useState<SelfAskRecord[]>([]);
  const history = useMemo(() => [...saved, ...unsaved], [saved, unsaved]);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string): void =>
    setOpenIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [pendingQ, setPendingQ] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const toBottom = (): void => {
    requestAnimationFrame(() =>
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      }),
    );
  };
  // 過去の質問を読み込む（初回は、端末に控えていた最近5問をFirestoreに移す）
  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await store.get(selfAskQ);
      const old = (() => {
        try {
          return (JSON.parse(localStorage.getItem(OLD_HISTORY_KEY) ?? "[]") as unknown[]).reverse();
        } catch {
          return [];
        }
      })();
      if (old.length > 0) {
        const have = new Set(list.map((r) => `${r.at}|${r.q}`));
        const moved = old
          .map((x, i) =>
            normalizeSelfAskRecord({
              ...(x as object),
              id: `old-${i}-${Date.now()}`,
              createdAt: `${(x as { at?: string }).at ?? ""}T00:00:0${i}`,
            }),
          )
          .filter((r): r is SelfAskRecord => r !== null && !have.has(`${r.at}|${r.q}`));
        for (const r of moved) await store.saveSelfAskRecord(r);
        localStorage.removeItem(OLD_HISTORY_KEY);
      }
      if (!alive) return;
      toBottom();
    })().catch((e: unknown) => console.error(e));
    return () => {
      alive = false;
    };
  }, [store]);
  const today = getTodayString();

  useEffect(() => {
    if (!user) return;
    let alive = true;
    void (async () => {
      const safe = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);
      const [profile, qa, rl, inputs, ratings, body, todos, buckets, letters, lifeLogs, strategies, family, entries, idx, pb] = await Promise.all([
        safe(store.get(profileQ), null),
        store.get(selfQAQ),
        safe(store.get(readingLogQ), { books: [] }),
        safe(store.get(dailyInputsQ), {}),
        safe(fetchRatings(user.uid), loadCachedRatings()),
        safe(fetchBodyDays(user.uid, 120), []),
        safe(store.get(todosQ), []),
        safe(store.get(bucketListQ), []),
        safe(store.get(legaciesQ), []),
        safe(store.get(lifeLogsQ), []),
        safe(store.get(strategiesQ), []),
        safe(store.get(familyMembersQ), []),
        safe(store.get(diaryQ), []),
        safe(store.get(diaryIndexQ), {}),
        safe(store.get(peopleQ), { people: [], relations: [] }),
      ]);
      if (!alive) return;
      setData({
        self: {
          today,
          profile,
          qa,
          books: rl.books,
          readingByDate: finishedByDate(rl.books),
          inputs,
          ratings,
          body,
          todos,
          buckets,
          letters,
          lifeLogs,
          strategies,
          family,
          people: pb.people,
        },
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
    setPendingQ(question.trim());
    setQ("");
    toBottom();
    try {
      const notes: Record<string, string> = {};
      const { inputs, ratings, readingByDate } = data.self;
      for (const d of new Set([...Object.keys(inputs), ...Object.keys(ratings), ...Object.keys(readingByDate)])) {
        const n = dayNote(d, inputs, ratings, readingByDate);
        if (n) notes[d] = n;
      }
      // 実際に Gemini が返したトークン数から、今回の費用も出す
      const { result: res, usage } = await trackUsage(() =>
        askSelf(
          (parts, opts) => askGemini(key, parts, opts),
          {
            question: question.trim(),
            context,
            entries: data.entries,
            idx: data.idx,
            notes,
            today,
            words,
          },
          mode,
        ),
      );
      const now = new Date();
      const rec: SelfAskRecord = {
        id: `q${now.getTime()}`,
        q: question.trim(),
        at: today,
        createdAt: now.toISOString(),
        usage,
        ...(est ? { estimate: est.yen } : {}),
        ...res,
      };
      setOpenIds((cur) => new Set(cur).add(rec.id));
      toBottom();
      // 全部残す（保存に失敗しても答えは見える）
      void store.saveSelfAskRecord(rec).catch((e: unknown) => {
        console.error(e);
        setUnsaved((cur) => [...cur, rec]);
        setError("答えは出たけど、控えを保存できなかった");
      });
    } catch (e) {
      console.error(e);
      setQ(question.trim());
      setError(e instanceof GeminiError ? e.message : "うまく答えられなかった");
    } finally {
      setBusy(false);
      setPendingQ(null);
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
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: BG_COLOR,
        display: "flex",
        flexDirection: "column",
        ...box,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "calc(10px + env(safe-area-inset-top)) 14px 10px",
          borderBottom: `1px solid ${LINE}`,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="閉じる"
          style={{
            background: "transparent",
            border: "none",
            color: TEXT_SUB,
            fontSize: "1.2rem",
            padding: "4px 8px",
          }}
        >
          ✕
        </button>
        <span style={{ fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN }}>自分についてAIに聞く</span>
      </div>
      {/* minHeight: 0 がないと、縦並びの中で中身の高さに伸びてしまいスクロールできなかった（2026-12-20 夜） */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
          padding: "14px 14px 20px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <AiIcon />
          <div
            style={{
              ...aiBubble,
              fontSize: "0.86rem",
              color: TEXT_SUB,
              lineHeight: 1.75,
            }}
          >
            自分の説明書の答え・好きなもの・読書記録・インプット・調子とからだ・年表・VISION・ToDo・日記を全部読んで答えるよ。何でも聞いてね。
          </div>
        </div>
        {history.length === 0 && !pendingQ && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              paddingLeft: 40,
            }}
          >
            {EXAMPLES.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setQ(x)}
                style={{
                  fontSize: "0.78rem",
                  color: TEXT_SUB,
                  background: "transparent",
                  border: `1px solid ${LINE_2}`,
                  borderRadius: 999,
                  padding: "4px 11px",
                }}
              >
                {x}
              </button>
            ))}
          </div>
        )}
        {history.length > 0 && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, paddingLeft: 2 }}>これまでの質問 {history.length}件（押すと開く）</span>}
        {history.map((h) => (
          <React.Fragment key={h.id}>
            <button
              type="button"
              onClick={() => toggleOpen(h.id)}
              aria-expanded={openIds.has(h.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                textAlign: "left",
                background: openIds.has(h.id) ? "transparent" : SURFACE,
                border: `1px solid ${LINE}`,
                borderRadius: 12,
                padding: "9px 12px",
                flexShrink: 0,
                color: TEXT_MAIN,
              }}
            >
              <span
                style={{
                  fontSize: "0.74rem",
                  color: TEXT_MUTED,
                  width: 40,
                  flexShrink: 0,
                }}
              >
                {shortDate(h.at)}
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: "0.86rem",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {h.q}
              </span>
              {h.mode === "deep" && (
                <span
                  style={{
                    fontSize: "0.66rem",
                    color: ACCENT,
                    border: `1px solid ${ACCENT}66`,
                    borderRadius: 999,
                    padding: "1px 6px",
                    flexShrink: 0,
                  }}
                >
                  熟考
                </span>
              )}
              <span
                style={{
                  color: TEXT_MUTED,
                  fontSize: "0.8rem",
                  flexShrink: 0,
                  transform: openIds.has(h.id) ? "rotate(90deg)" : "none",
                }}
              >
                ›
              </span>
            </button>
            {openIds.has(h.id) && (
              <>
                <UserBubble text={h.q} />
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "flex-start",
                    flexShrink: 0,
                  }}
                >
                  <AiIcon />
                  <div style={{ ...aiBubble, minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.68rem",
                        color: TEXT_MUTED,
                        marginBottom: 6,
                      }}
                    >
                      AI・{h.mode === "deep" ? "熟考" : "ふつう"}・{h.at.replaceAll("-", "/")}
                    </span>
                    <RichText text={h.answer} />
                    {h.dates.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 10,
                          marginTop: 10,
                          paddingTop: 8,
                          borderTop: `1px solid ${LINE}`,
                        }}
                      >
                        <span style={{ fontSize: "0.7rem", color: TEXT_MUTED }}>もとにした日記</span>
                        {h.dates.slice(0, 12).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => onPickDate(d)}
                            style={{
                              background: "transparent",
                              border: "none",
                              padding: 0,
                              color: ACCENT,
                              fontSize: "0.74rem",
                            }}
                          >
                            {d.replaceAll("-", "/")} ›
                          </button>
                        ))}
                      </div>
                    )}
                    {h.usage && (
                      <span
                        style={{
                          display: "block",
                          fontSize: "0.68rem",
                          color: TEXT_MUTED,
                          marginTop: 8,
                        }}
                      >
                        今回 約{yenText(h.usage.yen)}円（読んだ {Math.round(h.usage.input / 1000)}千・書いた {Math.round(h.usage.output / 1000)}千トークン
                        {h.estimate !== undefined ? `、目安は${h.estimate}円` : ""}）
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!window.confirm("この質問と答えを消す？")) return;
                        void store.deleteSelfAskRecord(h.id).catch((e: unknown) => console.error(e));
                      }}
                      style={{
                        display: "block",
                        marginTop: 6,
                        marginLeft: "auto",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        color: TEXT_MUTED,
                        fontSize: "0.7rem",
                      }}
                    >
                      消す
                    </button>
                  </div>
                </div>
              </>
            )}
          </React.Fragment>
        ))}
        {pendingQ && (
          <>
            <UserBubble text={pendingQ} />
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <AiIcon />
              <div style={{ ...aiBubble, color: TEXT_MUTED, fontSize: "0.86rem" }}>{mode === "deep" ? "記録を突き合わせて、じっくり考えています…" : "考えています…"}</div>
            </div>
          </>
        )}
        {error && <p style={errorTextStyle}>{error}</p>}
      </div>

      <div
        style={{
          borderTop: `1px solid ${LINE}`,
          padding: "10px 12px calc(10px + env(safe-area-inset-bottom))",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          background: BG_COLOR,
        }}
      >
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button type="button" onClick={() => setMode("normal")} style={chip(mode === "normal")}>
            ふつう
          </button>
          <button type="button" onClick={() => setMode("deep")} style={chip(mode === "deep")}>
            熟考
          </button>
          <span
            style={{
              fontSize: "0.7rem",
              color: TEXT_MUTED,
              flex: 2,
              textAlign: "right",
            }}
          >
            {!data ? "記録を読み込み中…" : `1回 約${est?.yen}円${mode === "deep" ? "・1〜2分" : ""}`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            value={q}
            onChange={(e) => setQ(e.target.value)}
            rows={2}
            placeholder={key ? "自分のことを聞く" : "設定でGeminiのキーを貼ると使える"}
            style={{
              ...textareaStyle,
              minHeight: 48,
              flex: 1,
              fontSize: "0.92rem",
            }}
          />
          <button
            type="button"
            disabled={!data || busy || !q.trim() || !key}
            onClick={() => void run(q)}
            style={{
              ...primaryButtonStyle,
              width: "auto",
              padding: "12px 16px",
              opacity: !data || busy || !q.trim() || !key ? 0.5 : 1,
            }}
          >
            {busy ? "…" : "聞く"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SelfAskPage;
