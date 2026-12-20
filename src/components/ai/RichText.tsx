// src/components/ai/RichText.tsx — AIの答えのマークダウン（見出し・太字・箇条書き）を見やすく出す（2026-12-20 夜）
// 「###」「**」がそのまま出ていたので。HTML は作らず React の要素で組む（中身をそのまま入れない）。
import React from "react";
import { TEXT_MAIN, TEXT_SUB, ACCENT } from "../uiStyles";

/** 行の中の **太字** */
const inline = (text: string, key: string): React.ReactNode[] =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? (
      <strong key={`${key}-${i}`} style={{ color: TEXT_MAIN, fontWeight: 700 }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={`${key}-${i}`}>{part.replace(/(^|\s)\*(?=\S)|(?<=\S)\*(\s|$)/g, "$1$2")}</React.Fragment>
    ),
  );

const RichText: React.FC<{ text: string; size?: string }> = ({ text, size = "0.92rem" }) => {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: React.ReactNode[] = [];
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const k = `l${i}`;
    const h = line.match(/^(#{1,4})\s*(.+)$/);
    if (h) {
      const level = h[1].length;
      out.push(
        <div key={k} style={{ fontSize: level <= 2 ? "1.02rem" : "0.96rem", fontWeight: 700, color: level <= 2 ? ACCENT : TEXT_MAIN, margin: out.length ? "14px 0 4px" : "0 0 4px", lineHeight: 1.6 }}>
          {inline(h[2].replace(/\*\*/g, ""), k)}
        </div>,
      );
      return;
    }
    if (/^\s*([-*・]|\d+[.)．])\s+/.test(line)) {
      const m = line.match(/^(\s*)([-*・]|\d+[.)．])\s+(.*)$/)!;
      const bullet = /\d/.test(m[2]) ? m[2].replace(/[)．]/, ".") : "・";
      out.push(
        <div key={k} style={{ display: "flex", gap: 6, paddingLeft: m[1].length > 1 ? 16 : 2, lineHeight: 1.8 }}>
          <span style={{ color: ACCENT, flexShrink: 0 }}>{bullet}</span>
          <span style={{ minWidth: 0 }}>{inline(m[3], k)}</span>
        </div>,
      );
      return;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push(<hr key={k} style={{ border: "none", borderTop: `1px solid ${TEXT_SUB}33`, margin: "10px 0" }} />);
      return;
    }
    if (!line.trim()) {
      out.push(<div key={k} style={{ height: 8 }} />);
      return;
    }
    out.push(
      <div key={k} style={{ lineHeight: 1.85 }}>
        {inline(line, k)}
      </div>,
    );
  });
  return <div style={{ fontSize: size, color: TEXT_MAIN, overflowWrap: "anywhere", wordBreak: "break-word" }}>{out}</div>;
};

export default RichText;
