// src/components/home/parts.tsx — ホームのカードの共通の形
import React from "react";
import { ACCENT, SURFACE_2, TEXT_MAIN } from "../uiStyles";

/** ホームの写真の高さ */
export const HERO_HEIGHT = 226;
/** 写真の上の字が、まっ白な写真でも読めるように、上と下だけ暗くする（グラデーションを使うのはここだけ） */
export const scrim = "linear-gradient(180deg, rgba(20,19,15,0.68), rgba(20,19,15,0.54) 25%, rgba(20,19,15,0.05) 45%, rgba(20,19,15,0.05) 62%, rgba(20,19,15,0.6) 78%, rgba(20,19,15,0.86))";

export const homeCard: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", textAlign: "left", background: SURFACE_2, border: "none", borderRadius: 18, padding: "13px 16px", color: TEXT_MAIN };
/** 1行だけのカード（書いたあとの日記・知る・遺す） */
export const homeRow: React.CSSProperties = { ...homeCard, display: "flex", alignItems: "center", gap: 10, padding: "11px 16px" };
export const Chevron: React.FC = () => <span aria-hidden style={{ color: ACCENT, fontSize: "1.1rem", lineHeight: 1, flexShrink: 0 }}>›</span>;
export const Icon: React.FC<{ color: string; size?: number; children: React.ReactNode }> = ({ color, size = 20, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
    {children}
  </svg>
);
