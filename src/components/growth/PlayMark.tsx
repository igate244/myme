// src/components/growth/PlayMark.tsx — 動画の印（真ん中の▶）
import React from "react";

const PlayMark: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
    <span style={{ width: size, height: size, borderRadius: 999, background: "rgba(13,12,11,0.58)", boxShadow: "0 0 0 1px rgba(255,255,255,0.22)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <svg width={size * 0.4} height={size * 0.4} viewBox="0 0 12 12" style={{ marginLeft: size * 0.06 }}>
        <path d="M2.2 1.1v9.8a.6.6 0 0 0 .92.5l7.4-4.9a.6.6 0 0 0 0-1L3.12.6a.6.6 0 0 0-.92.5Z" fill="#fff" />
      </svg>
    </span>
  </span>
);

export default PlayMark;
