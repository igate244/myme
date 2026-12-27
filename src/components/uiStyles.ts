// src/components/uiStyles.ts
//
// 見た目の共通部品。2026年10月に「落ち着いたデザイン」に一新した。
// 2026-12-19（見た目C）：本人の希望で、ベースはダークのまま暖かみのある落ち着いた色（墨・生成り・砂色）に。
// 画面の並びは、ホーム（日記・ToDo・残高・知る・遺す）と、下のタブで 日記／年表／VISION／資産（2026-12-26）。
//   * グラデーション・光彩・すりガラスはやめて、平らな面と細い線で区切る
//   * 色は基本モノトーン。アクセント（ACCENT）は 1 色だけ、各セクションの色はくすませた色を差し色に使う
// export している名前は旧版と同じなので、画面側はこのファイルを差し替えるだけで新しい見た目になる。

import type { CSSProperties } from "react";

/* ---------------------------------------------------------------- 色 */

/** 見くらべ用：a＝もらった仕様どおり（Obsidian）、b＝MYMEに合わせた案 */
declare const __LOOK__: string;
export const LOOK: "a" | "b" | "c" = typeof __LOOK__ === "string" && (__LOOK__ === "a" || __LOOK__ === "b") ? __LOOK__ : "c";
const A = LOOK === "a";
export const IS_A = A;
/** c＝Bの枠線をごく薄くして、今のMYMEの色と印象に寄せた形（2026-12-27 21:12 本人の希望） */
const C = LOOK === "c";
export const IS_C = C;

export const BG_COLOR: string = A ? "#07080a" : C ? "#0d0c0b" : "#09090a";
/** 図の点の中や、下から出るシートなど、透けては困る所 */
export const SOLID: string = A ? "#121316" : C ? "#1d1b18" : "#171718";
export const SURFACE: string = A ? "rgba(255,255,255,0.05)" : C ? "rgba(255,244,224,0.04)" : "rgba(255,250,242,0.045)";
export const SURFACE_2: string = A ? "rgba(255,255,255,0.06)" : C ? "rgba(255,244,224,0.055)" : "rgba(255,250,242,0.06)";
export const LINE: string = A ? "rgba(255,255,255,0.15)" : C ? "rgba(255,244,224,0.06)" : "rgba(255,250,242,0.09)";
export const LINE_2: string = A ? "rgba(255,255,255,0.22)" : C ? "rgba(255,244,224,0.10)" : "rgba(255,250,242,0.18)";
export const TEXT_MAIN: string = A ? "rgba(255,255,255,0.95)" : C ? "#efe9dd" : "#f5f2ec";
export const TEXT_SUB: string = A ? "rgba(255,255,255,0.78)" : C ? "#c7bfb0" : "#cbc7bf";
export const TEXT_MUTED: string = A ? "rgba(255,255,255,0.57)" : C ? "#a0978a" : "#a19d95";
export const ACCENT: string = A ? "#f2f2f3" : C ? "#e4c59c" : "#e8c79c";
export const ACCENT_STRONG: string = A ? "#c9ccd3" : "#d4ad7c";
export const DANGER_COLOR: string = A ? "#d99a94" : C ? "#e5786d" : "#e5786d";
export const OK_COLOR: string = A ? "#f2f2f3" : C ? "#86c3a0" : "#8fc7a6";
export const WARN_COLOR = "#d9b26f";

/** 大きい数字の太さ */
export const NUM: CSSProperties = { fontWeight: A ? 200 : C ? 400 : 300, fontVariantNumeric: "tabular-nums", letterSpacing: A ? "-0.01em" : "-0.015em" };
/** 線の絵の太さ */
export const STROKE = A ? 1.5 : C ? 1.7 : 1.6;
export const RADIUS = A ? 26 : 22;

/** ガラスの枠。b は本物のぼかしを使わず、左上から入る縁の光で見せる（スクロールが重くならない） */
export const glass: CSSProperties = A
  ? {
      background: "rgba(255,255,255,0.05)",
      border: "1px solid rgba(255,255,255,0.16)",
      borderRadius: RADIUS,
      boxShadow: "0 24px 60px rgba(0,0,0,0.72), inset 0 1px 1px rgba(255,255,255,0.24), inset 0 -1px 1px rgba(255,255,255,0.05)",
      backdropFilter: "blur(40px) saturate(150%)",
      WebkitBackdropFilter: "blur(40px) saturate(150%)",
    }
  : C
    ? { background: "linear-gradient(168deg, rgba(48,44,39,0.78) 0%, rgba(33,30,27,0.80) 34%, rgba(25,23,21,0.86) 100%)", border: "1px solid rgba(255,244,228,0.035)", borderRadius: RADIUS }
  : {
      background:
        "linear-gradient(180deg, rgba(30,30,31,0.70), rgba(19,19,20,0.76)) padding-box, linear-gradient(155deg, rgba(255,249,240,0.46) 0%, rgba(255,250,242,0.15) 22%, rgba(255,250,242,0.08) 62%, rgba(255,249,240,0.20) 100%) border-box",
      border: "1px solid transparent",
      borderRadius: RADIUS,
      boxShadow: "0 10px 24px -14px rgba(0,0,0,0.7)",
    };

/** 上の段・下のタブ（中身が下を通るので、ここだけは両方とも本物のぼかし） */
export const barGlass: CSSProperties = A
  ? {
      background: "rgba(0,0,0,0.45)",
      border: "1px solid rgba(255,255,255,0.18)",
      boxShadow: "0 20px 48px rgba(0,0,0,0.75), inset 0 1px 1px rgba(255,255,255,0.22)",
      backdropFilter: "blur(40px) saturate(150%)",
      WebkitBackdropFilter: "blur(40px) saturate(150%)",
    }
  : C
    ? { background: "rgba(31,28,25,0.86)", border: "1px solid rgba(255,244,228,0.045)", backdropFilter: "blur(22px) saturate(140%)", WebkitBackdropFilter: "blur(22px) saturate(140%)" }
    : { background: "rgba(20,20,21,0.84)", border: "1px solid rgba(255,250,242,0.15)", backdropFilter: "blur(22px) saturate(140%)", WebkitBackdropFilter: "blur(22px) saturate(140%)" };

/** 選んでいるもの。塗りつぶさず、縁の光で浮かせる */
export const lit: CSSProperties = A
  ? { background: "rgba(255,255,255,0.12)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.25), inset 0 1.5px 1px rgba(255,255,255,0.28), 0 4px 16px rgba(0,0,0,0.35)" }
  : C
    ? { background: "linear-gradient(180deg, #ecd0aa, #dcbb8f)" }
    : { background: "linear-gradient(180deg, rgba(240,204,156,0.25), rgba(240,204,156,0.09))", boxShadow: "inset 0 0 0 1px rgba(240,206,160,0.40), inset 0 1px 0 rgba(255,236,208,0.50)" };
export const LIT_TEXT: string = A ? "rgba(255,255,255,0.95)" : C ? "#1a160f" : "#fbe9cd";

/** 選んでいないほうのボタン。c は線を引かず、うすい面だけで見せる */
export const choice: CSSProperties = C ? { background: SURFACE_2, border: "1px solid transparent" } : { background: "transparent", border: `1px solid ${LINE_2}` };

/** セクションごとの差し色（彩度を落とした色） */
export const SECTION_COLORS = {
  lifeLog: "#b4a0d8",
  growth: "#8fc4a1",
  bucketList: "#d9bd7a",
  strategy: "#8fb4d4",
  quotes: "#c9b48a",
  legacy: "#d1a0c4",
  profile: "#8cc5c0",
  body: A ? "#d5d8df" : C ? "#dba68c" : "#e3bd95",
  favorites: "#d99a9a",
} as const;

export const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", "Segoe UI", sans-serif';

/* ------------------------------------------------------- レイアウト */

export const contentMaxWidth = 600;

export const outerStyle: CSSProperties = {
  minHeight: "100dvh",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  background: "transparent",
  color: TEXT_MAIN,
  fontFamily: FONT_SANS,
  padding: 0,
};

export const fixedHeaderStyle: CSSProperties = {
  width: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  // 半透明だけだと下の文字が透けて見えた（2026-10-21）ので、濃いめの色＋ぼかし
  background: A ? "rgba(7,8,10,0.55)" : C ? "rgba(13,12,11,0.84)" : "rgba(10,10,11,0.84)",
  backdropFilter: A ? "blur(40px) saturate(150%)" : "blur(22px) saturate(140%)",
  WebkitBackdropFilter: A ? "blur(40px) saturate(150%)" : "blur(22px) saturate(140%)",
  zIndex: 100,
  flexShrink: 0,
  // 左右に消えていく細い線
  borderBottom: "1px solid transparent",
  borderImage: `linear-gradient(90deg, transparent, ${A ? "rgba(255,255,255,0.45)" : C ? "rgba(255,244,228,0.07)" : "rgba(255,249,240,0.28)"} 50%, transparent) 1`,
  padding: "calc(10px + env(safe-area-inset-top)) 16px 10px",
  position: "sticky",
  top: 0,
};

export const scrollAreaStyle: CSSProperties = {
  width: "100%",
  flexGrow: 1,
  padding: "16px",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
};

export const cardStyle: CSSProperties = {
  width: "100%",
  maxWidth: contentMaxWidth,
  ...glass,
  padding: 16,
  marginBottom: 12,
  boxSizing: "border-box",
};

/* ----------------------------------------------------------- モーダル */

export const modalOverlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  backgroundColor: "rgba(0, 0, 0, 0.6)",
  display: "flex",
  justifyContent: "center",
  alignItems: "flex-end",
  zIndex: 1000,
  padding: 0,
  boxSizing: "border-box",
};

export const modalContentStyle: CSSProperties = {
  width: "100%",
  maxWidth: 560,
  maxHeight: "88dvh",
  overflowY: "auto",
  margin: 0,
  backgroundColor: SOLID,
  border: `1px solid ${LINE}`,
  borderBottom: "none",
  borderRadius: "18px 18px 0 0",
  padding: "20px 16px calc(20px + env(safe-area-inset-bottom))",
  boxSizing: "border-box",
  color: TEXT_MAIN,
};

/* ------------------------------------------------------------- 文字 */

export const sectionTitleStyle: CSSProperties = {
  fontSize: "1.1rem",
  fontWeight: A ? 300 : 600,
  margin: "0 0 14px",
  color: TEXT_MAIN,
  letterSpacing: A ? "0.26em" : "0.06em",
};

export const labelStyle: CSSProperties = {
  display: "block",
  fontSize: "0.8rem",
  fontWeight: 600,
  color: TEXT_MUTED,
  marginBottom: 6,
};

/* ----------------------------------------------------------- 入力欄 */

export const inputStyle: CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 10,
  border: `1px solid ${LINE_2}`,
  backgroundColor: "rgba(0,0,0,0.28)",
  color: TEXT_MAIN,
  fontSize: "1rem",
  outline: "none",
  boxSizing: "border-box",
};

export const textareaStyle: CSSProperties = {
  ...inputStyle,
  resize: "vertical",
  lineHeight: 1.7,
};

/* ----------------------------------------------------------- ボタン */

export const primaryButtonStyle: CSSProperties = {
  width: "100%",
  padding: "13px 18px",
  borderRadius: 10,
  border: "none",
  cursor: "pointer",
  ...lit,
  color: LIT_TEXT,
  fontWeight: 600,
  fontSize: "0.95rem",
};

export const secondaryButtonStyle: CSSProperties = {
  padding: "10px 14px",
  borderRadius: 10,
  border: `1px solid ${LINE_2}`,
  cursor: "pointer",
  background: "transparent",
  color: TEXT_SUB,
  fontWeight: 500,
  fontSize: "0.9rem",
};

export const backButtonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 2,
  padding: "6px 8px 6px 2px",
  border: "none",
  background: "transparent",
  color: TEXT_SUB,
  fontSize: "0.95rem",
  cursor: "pointer",
};

export const tabButtonStyle: CSSProperties = {
  flex: 1,
  padding: "10px 0",
  background: "transparent",
  border: "none",
  borderBottom: "2px solid transparent",
  color: TEXT_MUTED,
  fontWeight: 600,
  cursor: "pointer",
};

/* ----------------------------------------------------- 共通パーツ */

/** 絞り込み用のチップ（丸いタグボタン） */
export const chipStyle = (active: boolean, color = ACCENT): CSSProperties => ({
  padding: "5px 12px",
  borderRadius: 999,
  fontSize: "0.78rem",
  whiteSpace: "nowrap",
  cursor: "pointer",
  border: active ? `1px solid ${color}` : `1px solid ${LINE_2}`,
  background: active ? `${color}1f` : "transparent",
  color: active ? color : TEXT_MUTED,
  fontWeight: active ? 700 : 500,
});

/** 絞り込みチップを横に並べる行 */
export const chipRowStyle: CSSProperties = {
  display: "flex",
  gap: 6,
  overflowX: "auto",
  paddingBottom: 2,
};

/** ヘッダー右側の「＋追加」ボタン */
export const addButtonStyle: CSSProperties = {
  ...primaryButtonStyle,
  width: "auto",
  padding: "7px 14px",
  fontSize: "0.88rem",
  minWidth: 64,
};

/** 背景も枠も持たないアイコンだけのボタン */
export const iconButtonStyle: CSSProperties = {
  background: "transparent",
  border: "none",
  fontSize: "1.1rem",
  cursor: "pointer",
  padding: 4,
  lineHeight: 1,
  color: TEXT_MUTED,
};

export const errorTextStyle: CSSProperties = {
  color: DANGER_COLOR,
  fontSize: "0.85rem",
  margin: "8px 0 0",
};

/** 「まだ記録がありません」等の案内 */
export const emptyStateStyle: CSSProperties = {
  textAlign: "center",
  color: TEXT_MUTED,
  marginTop: 32,
  padding: 20,
  border: `1px dashed ${LINE_2}`,
  borderRadius: 12,
  fontSize: "0.9rem",
  lineHeight: 1.8,
};

export const progressTrackStyle: CSSProperties = {
  width: "100%",
  height: 4,
  background: LINE,
  borderRadius: 2,
  overflow: "hidden",
};

export const progressFillStyle = (percent: number, color: string): CSSProperties => ({
  width: `${Math.max(0, Math.min(100, percent))}%`,
  height: "100%",
  background: color,
  borderRadius: 2,
  transition: "width 0.3s",
});

/* ------------------------------------------------- 下のタブ（見た目C） */

/** 下のタブの高さ（安全領域を除く） */
export const NAV_HEIGHT: number = A ? 76 : 68;

/** タブのあるページの、いちばん上の大きな見出し */
export const pageTitleStyle: CSSProperties = {
  fontSize: A ? "1.05rem" : "1.25rem",
  fontWeight: A ? 300 : 600,
  margin: 0,
  color: TEXT_MAIN,
  letterSpacing: A ? "0.26em" : "0.06em",
};

/** カードの小見出し（「この日の過去」など） */
export const cardLabelStyle: CSSProperties = {
  display: "block",
  fontSize: "0.72rem",
  color: TEXT_MUTED,
  fontWeight: 500,
  marginBottom: 6,
  letterSpacing: "0.06em",
};
