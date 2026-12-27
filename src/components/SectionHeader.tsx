// src/components/SectionHeader.tsx
//
// 各セクションの上部にある「戻る / タイトル / 右側のボタン」の並びは
// 全画面でほぼ同じ形だったため、1 つの部品にまとめた。

import React from "react";
import { useHub } from "./HubContext";
import {
  fixedHeaderStyle,
  contentMaxWidth,
  sectionTitleStyle,
  IS_A,
  backButtonStyle,
} from "./uiStyles";

type Props = {
  title: React.ReactNode;
  onBack: () => void;
  /** 戻るボタンの文字（既定は 戻る） */
  backLabel?: string;
  /** タイトル左の小さな目印の色 */
  accentColor?: string;
  /** 右端に置く要素（追加ボタンなど）。無い場合は左右の重心を保つ余白が入る */
  action?: React.ReactNode;
  /** タイトル行の下に置く検索・絞り込みなど */
  children?: React.ReactNode;
};

const SectionHeader: React.FC<Props> = ({
  title: ownTitle,
  onBack,
  backLabel = "戻る",
  accentColor: ownColor,
  action,
  children,
}) => {
  // 「じぶん」「これから」の中から開いたときは、戻るボタンに親の名前を出す
  const hub = useHub();
  const title = ownTitle;
  const accentColor = ownColor;
  const hasBelow = Boolean(children);
  const backText = hub?.backLabel ?? backLabel;
  return (
  <div style={fixedHeaderStyle}>
    <div
      style={{
        width: "100%",
        maxWidth: contentMaxWidth,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        marginBottom: hasBelow ? 12 : 0,
      }}
    >
      <button type="button" style={{ ...backButtonStyle, whiteSpace: "nowrap", flexShrink: 0 }} onClick={onBack}>
        <span style={{ fontSize: "1.5rem", lineHeight: 1, marginTop: -2 }}>‹</span>{backText}
      </button>

      <h2
        style={{
          ...sectionTitleStyle,
          fontSize: "1.1rem",
          margin: 0,
          whiteSpace: "nowrap",
          // 長い項目の名前は、はみ出さずに切れるように
          ...(typeof title === "string" ? { minWidth: 0, overflow: "hidden" } : { flexShrink: 0 }),
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        {accentColor && !IS_A && <span style={{ width: 8, height: 8, borderRadius: 999, background: accentColor }} />}
        {IS_A && title === "からだ" ? "BODY" : title}
      </h2>

      {action ?? <div style={{ width: 64 }} />}
    </div>

    {children && (
      <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 8 }}>
        {children}
      </div>
    )}
  </div>
  );
};

export default SectionHeader;
