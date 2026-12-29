// src/components/FullPage.tsx — 今の画面の上に重ねる、全面の画面（下のタブも隠す）。閉じるのは使う側（useBackClose も）
import React, { useEffect } from "react";
import { BG_COLOR, FONT_SANS, TEXT_MAIN, contentMaxWidth, fixedHeaderStyle } from "./uiStyles";

/** 重なっている枚数（閉じる順が前後しても、最後の1枚が閉じるまで下を止めておく） */
let open = 0;

type Props = {
  label: string;
  header: React.ReactNode;
  children: React.ReactNode;
  /** 中身を縦いっぱいに使う（写真を大きく出す） */
  fill?: boolean;
  bodyProps?: React.ComponentProps<"div">;
};

const FullPage: React.FC<Props> = ({ label, header, children, fill, bodyProps }) => {
  // 重ねている間、下の画面が一緒に動かないように
  useEffect(() => {
    open += 1;
    document.documentElement.style.overflowY = "hidden";
    return () => {
      open -= 1;
      if (open === 0) document.documentElement.style.overflowY = "";
    };
  }, []);
  return (
    <div role="dialog" aria-label={label} style={{ position: "fixed", inset: 0, zIndex: 900, overflowY: "auto", overscrollBehavior: "contain", background: `radial-gradient(130% 46% at 80% -8%, rgba(206,184,158,0.16) 0%, rgba(140,124,106,0.06) 44%, transparent 80%), ${BG_COLOR}`, color: TEXT_MAIN, fontFamily: FONT_SANS, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ ...fixedHeaderStyle, background: "rgba(20,18,16,0.88)" }}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>{header}</div>
      </div>
      <div {...bodyProps} style={{ width: "100%", maxWidth: contentMaxWidth, flex: fill ? "1 0 auto" : undefined, display: fill ? "flex" : undefined, flexDirection: "column", padding: `14px 16px calc(${fill ? 20 : 40}px + env(safe-area-inset-bottom))`, ...bodyProps?.style }}>{children}</div>
    </div>
  );
};

export default FullPage;
