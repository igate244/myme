// src/components/jibun/ReviewPage.tsx — 自分の説明書の見直し（2026-12-21。毎年の誕生日の前の日にToDoでお知らせ、ほかにもいつでも）
// 今の答え（前から続いている答え）を全部入れた状態で開き、変わったところだけ直して「今日の答えとして残す」。
// 残した答えは日付つきで SelfQA.history に別に残り、前の答えと見比べられる。
import React, { useMemo, useState } from "react";
import { BOXES, QUESTIONS, applyReview, pastAnswers, type SelfQA } from "../../domain/selfQA";
import { useBackClose } from "../../hooks/useBackClose";
import { BG_COLOR, inputStyle, textareaStyle, primaryButtonStyle, LINE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

const ReviewPage: React.FC<{ qa: SelfQA; today: string; fromTodo: boolean; onSave: (review: (qa: SelfQA) => SelfQA) => void; onClose: () => void }> = ({ qa, today, fromTodo, onSave, onClose }) => {
  useBackClose(true, onClose);
  const fmt = (d: string): string => d.replaceAll("-", "/");
  const initial = useMemo(() => Object.fromEntries(QUESTIONS.map((q) => [q.id, qa.answers[q.id]?.mine ?? qa.answers[q.id]?.ai ?? ""])), [qa]);
  const [texts, setTexts] = useState<Record<string, string>>(initial);
  // なぜ見直したか（必須）。誕生日の前の日のToDoから来たら「定期更新」
  const [reason, setReason] = useState(fromTodo ? "定期更新" : "");
  const last = [...(qa.history ?? [])].reverse()[0];
  const doneToday = last?.date === today;
  const changed = QUESTIONS.filter((q) => (texts[q.id] ?? "").trim() !== (initial[q.id] ?? "").trim()).length;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: BG_COLOR, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "calc(10px + env(safe-area-inset-top)) 14px 10px", borderBottom: `1px solid ${LINE}` }}>
        <button type="button" onClick={onClose} aria-label="閉じる" style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.2rem", padding: "4px 8px" }}>
          ✕
        </button>
        <span style={{ fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN }}>自分の説明書の見直し</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "14px 14px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
        <p style={{ margin: 0, fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.7 }}>
          今の答えを全部入れてある。変わったところだけ直して、下の「今日の答えとして残す」を押してね。前に残した答えは別に残って、見比べられる。
          {last && <span style={{ display: "block", color: TEXT_MUTED, marginTop: 4 }}>前に残したのは {fmt(last.date)}{doneToday ? "（今日の分は残し直すと入れかわる）" : ""}</span>}
        </p>
        {(qa.history ?? []).length > 0 && (
          <div>
            <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: ACCENT, marginBottom: 4 }}>これまでの見直し</span>
            {[...(qa.history ?? [])].reverse().map((h) => (
              <span key={h.date} style={{ display: "block", fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.7 }}>
                {fmt(h.date)}　{h.reason ?? "（理由なし）"}
              </span>
            ))}
          </div>
        )}
        {qa.values.length > 0 && (
          <div>
            <span style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: ACCENT, marginBottom: 4 }}>大事にしている価値観（大事な順）</span>
            <span style={{ fontSize: "0.86rem", color: TEXT_MAIN, lineHeight: 1.7 }}>{qa.values.join("・")}</span>
            <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED, marginTop: 2 }}>並べかえは「考え方」の箱で。残すと今の並びも一緒に残る</span>
          </div>
        )}
        {BOXES.map((b) => (
          <div key={b.id} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <span style={{ fontSize: "0.86rem", fontWeight: 700, color: TEXT_MAIN, borderBottom: `1px solid ${LINE}`, paddingBottom: 4 }}>
              {b.icon} {b.label}
            </span>
            {QUESTIONS.filter((q) => q.box === b.id).map((q) => {
              const past = pastAnswers(qa, q.id, today)[0];
              return (
                <label key={q.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: "0.82rem", color: TEXT_SUB }}>{q.text}</span>
                  <textarea
                    value={texts[q.id] ?? ""}
                    onChange={(e) => setTexts((cur) => ({ ...cur, [q.id]: e.target.value }))}
                    rows={2}
                    placeholder="まだ答えていない（空のままでいい）"
                    style={{ ...textareaStyle, minHeight: 52, fontSize: "0.88rem" }}
                  />
                  {past && past.text.trim() !== (texts[q.id] ?? "").trim() && (
                    <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.6 }}>
                      {fmt(past.date)}：{past.text}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        ))}
      </div>
      <div style={{ borderTop: `1px solid ${LINE}`, padding: "10px 14px calc(10px + env(safe-area-inset-bottom))", background: BG_COLOR, display: "flex", flexDirection: "column", gap: 8 }}>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="なぜ見直した？（例：定期更新・転職した・子どもが生まれた）"
          style={{ ...inputStyle, fontSize: "0.88rem" }}
        />
        <button type="button" disabled={!reason.trim()} onClick={() => onSave((cur) => applyReview(cur, texts, today, reason))} style={{ ...primaryButtonStyle, opacity: reason.trim() ? 1 : 0.5 }}>
          今日の答えとして残す{changed > 0 ? `（${changed}か所直した）` : "（そのまま）"}
        </button>
      </div>
    </div>
  );
};

export default ReviewPage;
