// src/components/growth/TitleBody.tsx — 枠の無い文の欄。1行目が題、改行すると「くわしく」へ（MYME の残す画面と、sukulog の書く画面で同じ）
import React, { useLayoutEffect, useRef } from "react";
import { TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** 中身に合わせて高くなる、枠の無い文の欄 */
export const Grow: React.FC<{ at?: React.RefObject<HTMLTextAreaElement | null>; label: string; value: string; placeholder: string; onChange: (v: string) => void; onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; style: React.CSSProperties }> = ({ at, label, value, placeholder, onChange, onKeyDown, style }) => {
  const own = useRef<HTMLTextAreaElement>(null);
  const inner = at ?? own;
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, style.fontSize, inner]);
  return (
    <textarea
      ref={inner}
      aria-label={label}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      style={{ display: "block", width: "100%", padding: 0, border: "none", outline: "none", background: "transparent", resize: "none", overflow: "hidden", boxSizing: "border-box", fontFamily: "inherit", ...style }}
    />
  );
};

const titleText: React.CSSProperties = { fontSize: "1.24rem", fontWeight: 600, lineHeight: 1.5, color: TEXT_MAIN };
export const bodyText: React.CSSProperties = { fontSize: "1rem", lineHeight: 1.75, color: TEXT_SUB, minHeight: "1.75em" };

type Text = { title: string; body: string };
type Props = Text & {
  /** 何枚かを別々に残す時の「全部に付くひと言」 */
  forAll?: boolean;
  /** 何も書いていない間だけ出す、1行の案内 */
  hint?: string;
  onChange: (next: Partial<Text>) => void;
};

const TitleBody: React.FC<Props> = ({ title, body, forAll = false, hint, onChange }) => {
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const goTo = (at: React.RefObject<HTMLTextAreaElement | null>, n: number): void =>
    void requestAnimationFrame(() => {
      at.current?.focus();
      at.current?.setSelectionRange(n, n);
    });
  /** 1行目で改行したら、続きへ */
  const setTitle = (v: string): void => {
    const cut = v.indexOf("\n");
    if (cut < 0) return onChange({ title: v });
    onChange({ title: v.slice(0, cut), body: [v.slice(cut + 1), body].filter(Boolean).join("\n") });
    goTo(bodyRef, 0);
  };
  const backToTitle = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key !== "Backspace" || e.nativeEvent.isComposing || e.currentTarget.selectionStart !== 0 || e.currentTarget.selectionEnd !== 0) return;
    e.preventDefault();
    const cut = body.indexOf("\n");
    onChange({ title: title + (cut < 0 ? body : body.slice(0, cut)), body: cut < 0 ? "" : body.slice(cut + 1) });
    goTo(titleRef, title.length);
  };
  return (
    <div style={{ flex: "1 0 auto", padding: "16px 2px 14px", minHeight: forAll ? 0 : "6.5rem" }} onClick={(e) => e.target === e.currentTarget && (body ? bodyRef : titleRef).current?.focus()}>
      <Grow at={titleRef} label={forAll ? "全部に付くひと言" : "何があった？"} value={title} placeholder={forAll ? "全部に付くひと言（なくてもいい）" : "何があった？"} onChange={setTitle} style={forAll && !title ? { ...titleText, fontSize: "1rem", fontWeight: 500 } : titleText} />
      {title || body ? (
        <Grow at={bodyRef} label="つづき" value={body} placeholder="くわしく（なくてもいい）" onChange={(v) => onChange({ body: v })} onKeyDown={backToTitle} style={bodyText} />
      ) : (
        hint && <p style={{ margin: "2px 0 0", fontSize: "0.76rem", lineHeight: 1.6, color: TEXT_MUTED, pointerEvents: "none" }}>{hint}</p>
      )}
    </div>
  );
};

export default TitleBody;
