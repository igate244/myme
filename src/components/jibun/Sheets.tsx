// src/components/jibun/Sheets.tsx — じぶんの下から出る入力（質問に答える・コレクションに足す・ひと言を直す）
import React, { useEffect, useRef, useState } from "react";
import type { Answer, CollectionItem, Question } from "../../domain/selfQA";
import { COLLECTION_CATS } from "../../domain/selfQA";
import { useBackClose } from "../../hooks/useBackClose";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";
import { modalOverlayStyle, modalContentStyle, textareaStyle, inputStyle, primaryButtonStyle, secondaryButtonStyle, TEXT_SUB, TEXT_MUTED, ACCENT, LINE, DANGER_COLOR } from "../uiStyles";

const Shell: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => {
  const box = useKeyboardViewport();
  useBackClose(true, onClose);
  return (
    <div style={{ ...modalOverlayStyle, ...box }} onClick={onClose}>
      <div style={{ ...modalContentStyle, display: "flex", flexDirection: "column", gap: 12 }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
};

const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: "4px 0", fontSize: "0.82rem", textAlign: "left" };

/** 質問に答える（1枚ずつ。「保存して次へ」で次の空いている質問へ） */
export const QuestionSheet: React.FC<{
  question: Question;
  answer?: Answer;
  position: string;
  hasNext: boolean;
  onSave: (mine: string | undefined, next: boolean) => void;
  onSkip?: () => void;
  onClose: () => void;
}> = ({ question, answer, position, hasNext, onSave, onSkip, onClose }) => {
  const [text, setText] = useState(answer?.mine ?? "");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setText(answer?.mine ?? "");
    ref.current?.focus();
  }, [question.id, answer?.mine]);
  return (
    <Shell onClose={onClose}>
      <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{position}</span>
      <span style={{ fontSize: "1.1rem", fontWeight: 700, lineHeight: 1.5 }}>{question.text}</span>
      <textarea ref={ref} value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="一言でいい" style={{ ...textareaStyle, minHeight: 84 }} />
      {answer?.ai && (
        <div style={{ border: `1px dashed ${LINE}`, borderRadius: 12, padding: "8px 12px" }}>
          <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>AIが日記から読んだ下書き</span>
          <span style={{ display: "block", fontSize: "0.9rem", color: TEXT_SUB, lineHeight: 1.7 }}>{answer.ai}</span>
          <button type="button" onClick={() => setText(answer.ai!)} style={linkBtn}>
            これを使って直す
          </button>
        </div>
      )}
      <div style={{ display: "flex", gap: 8 }}>
        {hasNext && (
          <button type="button" onClick={() => onSave(text.trim() || undefined, true)} style={{ ...primaryButtonStyle, flex: 2 }}>
            保存して次へ
          </button>
        )}
        <button type="button" onClick={() => onSave(text.trim() || undefined, false)} style={hasNext ? { ...secondaryButtonStyle, flex: 1 } : primaryButtonStyle}>
          保存
        </button>
      </div>
      {onSkip && hasNext && (
        <button type="button" onClick={onSkip} style={{ ...linkBtn, color: TEXT_MUTED, textAlign: "center" }}>
          この質問はとばす
        </button>
      )}
    </Shell>
  );
};

/** コレクションに足す・直す。足したあとも開いたままで続けて足せる */
export const CollectionSheet: React.FC<{
  cat: string;
  item: CollectionItem | null;
  /** インプットの記録から足すとき：名前を入れておき、種類も選べるようにする */
  initialTitle?: string;
  onAdd: (title: string, note: string | undefined, cat: string) => void;
  onSave: (item: CollectionItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}> = ({ cat: initialCat, item, initialTitle, onAdd, onSave, onDelete, onClose }) => {
  const [cat, setCat] = useState(initialCat);
  const c = COLLECTION_CATS.find((x) => x.id === cat) ?? COLLECTION_CATS[COLLECTION_CATS.length - 1];
  const [title, setTitle] = useState(item?.title ?? initialTitle ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [added, setAdded] = useState<string[]>([]);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Shell onClose={onClose}>
      <span style={{ fontSize: "1.05rem", fontWeight: 700 }}>
        {c.icon} {c.label}
        {item ? "" : "に足す"}
      </span>
      {initialTitle !== undefined && !item && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {COLLECTION_CATS.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setCat(x.id)}
              style={{ fontSize: "0.76rem", padding: "3px 10px", borderRadius: 999, border: `1px solid ${cat === x.id ? ACCENT : LINE}`, background: cat === x.id ? `${ACCENT}22` : "transparent", color: cat === x.id ? ACCENT : TEXT_MUTED }}
            >
              {x.icon} {x.label}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          if (item) {
            onSave({ ...item, title: title.trim(), note: note.trim() || undefined });
            return;
          }
          onAdd(title.trim(), note.trim() || undefined, cat);
          setAdded((a) => [...a, title.trim()]);
          setTitle("");
          setNote("");
          ref.current?.focus();
        }}
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <input ref={ref} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.placeholder} autoFocus style={inputStyle} enterKeyHint="done" />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ひとことメモ（なくていい）" style={{ ...inputStyle, fontSize: "0.88rem" }} />
        <button type="submit" disabled={!title.trim()} style={primaryButtonStyle}>
          {item ? "保存" : "足す"}
        </button>
      </form>
      {added.length > 0 && <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>足した：{added.join("、")}（続けて足せる）</span>}
      {item && (
        <button type="button" onClick={() => onDelete(item.id)} style={{ ...linkBtn, color: DANGER_COLOR, textAlign: "center" }}>
          消す
        </button>
      )}
    </Shell>
  );
};

/** ひと言でいうと を自分で直す */
export const SummarySheet: React.FC<{ value?: string; onSave: (v: string | undefined) => void; onClose: () => void }> = ({ value, onSave, onClose }) => {
  const [text, setText] = useState(value ?? "");
  return (
    <Shell onClose={onClose}>
      <span style={{ fontSize: "1.05rem", fontWeight: 700 }}>ひと言でいうと</span>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="パッと「どんな人？」と聞かれたら" autoFocus style={{ ...textareaStyle, minHeight: 140 }} />
      <button type="button" onClick={() => onSave(text.trim() || undefined)} style={primaryButtonStyle}>
        保存
      </button>
    </Shell>
  );
};

/** 前の記録（消さずに残してある画面）への入口 */
export const OldRecordsSheet: React.FC<{ onPick: (tab: string) => void; onClose: () => void }> = ({ onPick, onClose }) => (
  <Shell onClose={onClose}>
    <span style={{ fontSize: "1.05rem", fontWeight: 700 }}>前の記録</span>
    <span style={{ fontSize: "0.82rem", color: TEXT_SUB, lineHeight: 1.7 }}>前の形で書いたものは消さずに残してある。見たいときだけここから開く。</span>
    {[
      { tab: "favorites", label: "好きなもの（前の形）" },
      { tab: "profile", label: "自己分析" },
      { tab: "strategy", label: "真理図鑑" },
      { tab: "quotes", label: "名言" },
    ].map((m) => (
      <button key={m.tab} type="button" onClick={() => onPick(m.tab)} style={{ ...secondaryButtonStyle, textAlign: "left" }}>
        {m.label}
      </button>
    ))}
  </Shell>
);
