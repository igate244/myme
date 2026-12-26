// src/components/jibun/SelfAskPage.tsx — 自分についてAIに聞く（じぶんタブから開く1ページ、2026-12-20 夜）
// MYME の全部の記録（日記・お金・読書・調子とからだ・年表・家族・VISION・ToDo・自分の説明書 など。一覧は domain/askSources.ts）をもとに答える。
// ふつう／熟考を選べて、押す前に費用の目安を出す。答えの下に実際の費用。
// 質問と答えは全部 Firestore（users/{uid}/selfAsk）に残し、日付と質問で畳んで並べる（v2.25）。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { selfAskQ } from "../../store/queries";
import { useLiveOr } from "../../store/useLive";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { normalizeSelfAskRecord, type SelfAskRecord } from "../../domain/selfAsk";
import { GeminiError } from "../../infrastructure/gemini";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import AskNotes from "../ai/AskNotes";
import RichText from "../ai/RichText";
import { useAsk } from "../ai/useAsk";
import { getTodayString } from "../../utils/dateUtils";
import { BG_COLOR, chipStyle, textareaStyle, primaryButtonStyle, errorTextStyle, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

/** v2.24 までは端末に最近5問だけ控えていた（新しい順）。初回にFirestoreへ移す */
const OLD_HISTORY_KEY = "myme.selfAsk";

/** 聞ける質問の例（押すと入る。広い質問は熟考にする） */
const EXAMPLES: Array<[string, "normal" | "deep"]> = [
  ["出費が多かった月、何があった？", "normal"],
  ["調子がいい日はよく眠れてる？", "normal"],
  ["読んだ本で、日記にも出てくるのは？", "normal"],
  ["去年より何にお金を使ってる？", "normal"],
  ["今年を全部ふり返って", "deep"],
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

const shortDate = (d: string): string => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

const SelfAskPage: React.FC<{
  onClose: () => void;
  onPickDate: (date: string) => void;
}> = ({ onClose, onPickDate }) => {
  const store = useLifeStore();
  const ask = useAsk();
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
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

  const est = ask.estimate(mode);

  const run = async (question: string): Promise<void> => {
    if (!ask.ready || !question.trim() || busy) return;
    setBusy(true);
    setError(null);
    setPendingQ(question.trim());
    setQ("");
    toBottom();
    try {
      const { result: res, usage, estimate } = await ask.run(question.trim(), mode);
      const now = new Date();
      const rec: SelfAskRecord = {
        id: `q${now.getTime()}`,
        q: question.trim(),
        at: today,
        createdAt: now.toISOString(),
        usage,
        estimate,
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
            日記・お金・読書・体のこと・家族の記録・VISION、MYMEの記録ぜんぶから答えるよ。くわしい中身は、質問に合うものだけ選んで読む。手紙は、手紙のことを聞いたときだけ。
          </div>
        </div>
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
                    <AskNotes answer={h} usage={h.usage} estimate={h.estimate} />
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
        {(error ?? ask.error) && <p style={errorTextStyle}>{error ?? ask.error}</p>}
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
        {!q && !busy && (
          <div role="group" aria-label="質問の例" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", margin: "0 -12px", padding: "0 12px" }}>
            {EXAMPLES.map(([x, m]) => (
              <button
                key={x}
                type="button"
                onClick={() => {
                  setQ(x);
                  setMode(m);
                }}
                style={{ ...chipStyle(false), color: TEXT_SUB, flexShrink: 0 }}
              >
                {x}
              </button>
            ))}
          </div>
        )}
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
            {est === null ? (ask.error ? "" : "記録を読み込み中…") : `1回 約${est}円${mode === "deep" ? "・広くじっくり・1〜2分" : ""}`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            value={q}
            onChange={(e) => setQ(e.target.value)}
            rows={2}
            placeholder={ask.key ? "自分のことを聞く" : "設定でGeminiのキーを貼ると使える"}
            style={{
              ...textareaStyle,
              minHeight: 48,
              flex: 1,
              fontSize: "0.92rem",
            }}
          />
          <button
            type="button"
            disabled={!ask.ready || busy || !q.trim() || !ask.key}
            onClick={() => void run(q)}
            style={{
              ...primaryButtonStyle,
              width: "auto",
              padding: "12px 16px",
              opacity: !ask.ready || busy || !q.trim() || !ask.key ? 0.5 : 1,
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
