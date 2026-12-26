// src/components/home/parts.tsx — ホームのカードの共通の形
import React from "react";
import { ACCENT, SURFACE_2, TEXT_MAIN } from "../uiStyles";

export const homeCard: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", textAlign: "left", background: SURFACE_2, border: "none", borderRadius: 18, padding: "13px 16px", color: TEXT_MAIN };
/** 1行だけのカード（書いたあとの日記・CORE） */
export const homeRow: React.CSSProperties = { ...homeCard, display: "flex", alignItems: "center", gap: 10, padding: "11px 16px" };
export const Chevron: React.FC = () => <span aria-hidden style={{ color: ACCENT, fontSize: "1.1rem", lineHeight: 1, flexShrink: 0 }}>›</span>;
export const Icon: React.FC<{ color: string; size?: number; children: React.ReactNode }> = ({ color, size = 20, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
    {children}
  </svg>
);
