// src/components/SaveNotice.tsx — 保存がサーバーに届かなかったときの知らせ（App に1つ置く）
// 電波が無いだけのときは出さない（つながったら自動で送られる）。断られたときだけ出る。
import React, { useEffect, useState } from "react";
import { onLateWriteFailure } from "../infrastructure/storageMode";
import { DANGER_COLOR, NAV_HEIGHT, SURFACE, TEXT_MAIN } from "./uiStyles";

const SaveNotice: React.FC = () => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    onLateWriteFailure(() => setShown(true));
    return () => onLateWriteFailure(() => undefined);
  }, []);
  if (!shown) return null;
  return (
    <button
      type="button"
      onClick={() => setShown(false)}
      style={{ position: "fixed", left: 12, right: 12, bottom: `calc(${NAV_HEIGHT + 12}px + env(safe-area-inset-bottom))`, zIndex: 1200, textAlign: "left", background: SURFACE, border: `1px solid ${DANGER_COLOR}`, borderRadius: 12, padding: "10px 14px", color: TEXT_MAIN, fontSize: "0.85rem", lineHeight: 1.6 }}
    >
      さっき書いた分が保存できていないみたい。設定からログアウトしてログインし直してみて。（押すと閉じる）
    </button>
  );
};

export default SaveNotice;
