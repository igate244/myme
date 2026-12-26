// src/components/money/BalanceSource.tsx — 残高のCSVの出し口（2026-12-26 本人「毎回探す大変」「やりたい時だけやるわ」→ 催促は出さない）
import React from "react";
import { browserUrl } from "../../domain/moneyBalance";
import { hintStyle, textButton } from "./common";

// 前のは公式サポートの記事にあるページ。後のはそのページの「ダウンロード」の行き先（公式の説明には無いので、だめなら前のから出してもらう）
const PAGE = "moneyforward.com/bs/history";
const FILE = `${PAGE}/csv`;

const Out: React.FC<{ address: string; children: React.ReactNode }> = ({ address, children }) => {
  const agent = navigator.userAgent;
  return (
    <a href={browserUrl(address, agent)} target={/Android/.test(agent) ? undefined : "_blank"} rel="noopener noreferrer" style={{ ...textButton, display: "block", textAlign: "left", textDecoration: "none", padding: "9px 0" }}>
      {children}
    </a>
  );
};

const BalanceSource: React.FC = () => (
  <>
    <Out address={FILE}>マネフォから残高のCSVを出す</Out>
    <Out address={PAGE}>マネフォの「資産推移」を開く</Out>
    <p style={hintStyle}>上でCSVが出てこないときは、下で開いた画面のいちばん下の「ダウンロード」から。</p>
  </>
);

export default BalanceSource;
