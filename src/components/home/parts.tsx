// src/components/home/parts.tsx — ホームのカードの共通の形
import React from "react";
import { ACCENT, glass, STROKE, TEXT_MAIN } from "../uiStyles";

export const homeCard: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", textAlign: "left", ...glass, padding: "13px 16px", color: TEXT_MAIN };
export const Chevron: React.FC = () => <span aria-hidden style={{ color: ACCENT, fontSize: "1.1rem", lineHeight: 1, flexShrink: 0 }}>›</span>;
export const Icon: React.FC<{ color: string; size?: number; children: React.ReactNode }> = ({ color, size = 20, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
    {children}
  </svg>
);
/** 「話す」の絵（ホームのいちばん上と、日記の右下で同じもの） */
export const MicIcon: React.FC<{ color: string; size?: number }> = ({ color, size }) => (
  <Icon color={color} size={size}>
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" />
  </Icon>
);
