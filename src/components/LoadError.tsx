// src/components/LoadError.tsx — 読み込めなかったときの1行（押すとやり直す）
import React from "react";
import { DANGER_COLOR, secondaryButtonStyle } from "./uiStyles";

const LoadError: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 0 12px", fontSize: "0.85rem", color: DANGER_COLOR }}>
    <span style={{ flex: 1 }}>{message}</span>
    <button type="button" onClick={onRetry} style={{ ...secondaryButtonStyle, padding: "5px 12px", fontSize: "0.8rem" }}>
      もう一度
    </button>
  </div>
);

export default LoadError;
