// src/components/todo/ShopMemo.tsx — 買い物メモの枠（ホームと「ToDoの全部」で同じ1つ）。中身の決まりは domain/shopMemo.ts
//
// 押せばその場で書けて、書いた分は少し手を止めたときに残る。閉じる前に残せなかった分は端末の控えから次に開いたときに入れる。
import React, { useEffect, useRef, useState } from "react";
import type { LifeStore } from "../../domain/LifeStore";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { fullest, NO_MEMO, undoable, undoMemo, writeMemo } from "../../domain/shopMemo";
import { shopMemoQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { ACCENT, errorTextStyle, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const DRAFT = "myme.shopMemoDraft";
const WAIT_MS = 600;
/** ホームで見せる行数。「全部見る」で広がる（店で見るとき、キーボードを出さずに読めるように） */
const LINES = 3;
/** 画面の上で何行になるか、だいたい（全角で21文字ほどで折り返す） */
const rowsOf = (text: string): number => text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil([...l].reduce((w, c) => w + (c < "\u0100" ? 0.55 : 1), 0) / 21)), 0);
const LINE_PX = 24;
const UNDO_MS = 24 * 60 * 60_000;

/** 書いている途中のもの。start：「消す前」として残す中身、base：最後に残した中身 */
interface Draft {
  start: string;
  base: string;
  text: string;
}
const readDraft = (): Draft | null => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as Partial<Draft> | null;
    return d && typeof d.start === "string" && typeof d.base === "string" && typeof d.text === "string" ? (d as Draft) : null;
  } catch {
    return null;
  }
};
const keepDraft = (d: Draft | null): void => {
  try {
    if (d) localStorage.setItem(DRAFT, JSON.stringify(d));
    else localStorage.removeItem(DRAFT);
  } catch {
    /* 控えられなくても、手を止めれば残る */
  }
};
const send = async (store: LifeStore, d: Draft): Promise<void> => {
  await store.changeShopMemo((now) => writeMemo(now, d.start, d.base, d.text, Date.now()));
  if (readDraft()?.text === d.text) keepDraft(null);
};

const link: React.CSSProperties = { background: "transparent", border: "none", padding: "7px 6px", margin: "-4px 0", fontSize: "0.76rem", color: ACCENT, whiteSpace: "nowrap", flexShrink: 0 };

const ShopMemo: React.FC<{ style?: React.CSSProperties; full?: boolean }> = ({ style, full }) => {
  const store = useLifeStore();
  const live = useLive(shopMemoQ);
  const saved = live.data ?? NO_MEMO;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [focused, setFocused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wide, setWide] = useState(Boolean(full));
  const now = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const area = useRef<HTMLTextAreaElement>(null);
  now.current = draft;

  const flush = (): void => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const d = now.current;
    if (!d || d.text === d.base) return;
    const next = { ...d, base: d.text };
    now.current = next;
    setDraft((cur) => (cur ? { ...cur, base: d.text } : cur));
    send(store, d).then(
      () => setFailed(false),
      (e: unknown) => {
        console.error(e);
        setFailed(true);
      },
    );
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    // 前に残しきれなかった分
    const left = readDraft();
    if (left) send(store, left).catch((e: unknown) => console.error(e));
    const hide = (): void => {
      if (document.visibilityState === "hidden") flushRef.current();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      flushRef.current();
    };
  }, [store]);

  const text = draft?.text ?? saved.text;
  const write = (value: string, soon = false, composing = false): void => {
    const cur = now.current ?? { start: saved.text, base: saved.text, text: saved.text };
    const d: Draft = { ...cur, start: composing ? cur.start : fullest(cur.start, cur.text, value), text: value };
    now.current = d;
    setDraft(d);
    keepDraft(d);
    clearTimeout(timer.current);
    if (soon) flush();
    else timer.current = setTimeout(() => flushRef.current(), WAIT_MS);
  };
  const before = undoable(saved, text);
  const undo = before && (focused || (text.trim() === "" && Date.now() - before.at < UNDO_MS));
  /** 押したときに書く欄から離れない（キーボードが閉じて、枠が動くのを防ぐ） */
  const stay = (e: React.PointerEvent | React.MouseEvent): void => e.preventDefault();
  const lines = rowsOf(text);
  const cut = !wide && !focused && lines > LINES;
  const head = focused || text !== "";

  return (
    <section aria-label="買い物メモ" style={{ width: "100%", boxSizing: "border-box", background: SURFACE_2, borderRadius: 18, padding: head ? "9px 15px 11px" : "10px 15px", ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 24 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ACCENT} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
          <path d="M5 8.5h14l-1.2 11.5H6.2z" />
          <path d="M8.5 11V7.5a3.5 3.5 0 017 0V11" />
        </svg>
        <button type="button" tabIndex={-1} onClick={() => area.current?.focus()} style={{ flex: 1, minWidth: 0, textAlign: "left", background: "transparent", border: "none", padding: 0, fontSize: head ? "0.78rem" : "0.88rem", color: TEXT_SUB, whiteSpace: "nowrap" }}>
          買い物メモ
        </button>
        {undo && (
          <button type="button" onPointerDown={stay} onMouseDown={stay} onClick={() => write(undoMemo(before.text, text), true)} style={link}>
            消す前に戻す
          </button>
        )}
        {focused && text.trim() !== "" && (
          <button type="button" onPointerDown={stay} onMouseDown={stay} onClick={() => write("", true)} style={{ ...link, color: TEXT_MUTED }}>
            全部消す
          </button>
        )}
      </div>
      <textarea
        data-kept
        ref={area}
        aria-label="買い物メモ"
        value={text}
        disabled={live.loading}
        rows={cut ? LINES : lines}
        onChange={(e) => write(e.target.value, false, (e.nativeEvent as InputEvent | undefined)?.isComposing === true)}
        onFocus={() => {
          setFocused(true);
          const d: Draft = { start: saved.text, base: saved.text, text: saved.text };
          now.current = d;
          setDraft(d);
        }}
        onBlur={() => {
          flush();
          setFocused(false);
          setDraft(null);
        }}
        style={
          {
            display: "block",
            width: "100%",
            boxSizing: "border-box",
            // 書いていないときは題名の行だけ。押すと下に書く所が開く
            height: head ? undefined : 0,
            fieldSizing: "content",
            maxHeight: cut ? LINES * LINE_PX : undefined,
            overflow: "hidden",
            resize: "none",
            margin: head ? "4px 0 0" : 0,
            padding: 0,
            border: "none",
            outline: "none",
            background: "transparent",
            color: TEXT_MAIN,
            fontSize: "0.95rem",
            lineHeight: `${LINE_PX}px`,
          } as React.CSSProperties
        }
      />
      {!full && !focused && lines > LINES && (
        <button type="button" onClick={() => setWide(!wide)} style={{ ...link, margin: "0 0 -5px", padding: "6px 0", color: TEXT_MUTED }}>
          {wide ? "たたむ" : "メモを全部見る"}
        </button>
      )}
      {failed && <p style={{ ...errorTextStyle, margin: "6px 0 0" }}>まだ残せていない。電波のある所で、もう一度開いてみて</p>}
    </section>
  );
};

export default ShopMemo;
