// src/views.ts — 画面の識別子（App と HomeMenu の両方から参照する）
//
// 2026-12-19 作り直し：入口は「きろく・じぶん・これから・からだ・設定」。
// じぶん・これからは中にタブを持つ（アドレスは #/jibun/strategy のように）。
export type SectionView = "kiroku" | "jibun" | "korekara" | "body" | "settings";

export type View = "home" | SectionView;

export type JibunTab = "profile" | "strategy" | "quotes" | "favorites";
export type KorekaraTab = "bucketList" | "legacy";

export type Route = { view: View; tab?: string };

export const HUB_TABS: Record<"jibun" | "korekara", Array<{ key: string; label: string }>> = {
  jibun: [
    { key: "favorites", label: "好きなもの" },
    { key: "strategy", label: "真理図鑑" },
    { key: "quotes", label: "名言" },
    { key: "profile", label: "自己分析" },
  ],
  korekara: [
    { key: "bucketList", label: "やりたいこと" },
    { key: "legacy", label: "遺すもの" },
  ],
};

/** 作り直し前のアドレス（#/strategy など）も、新しい場所で開けるようにする */
const OLD_ROUTES: Record<string, Route> = {
  lifeLog: { view: "kiroku" },
  growth: { view: "kiroku" },
  strategy: { view: "jibun", tab: "strategy" },
  quotes: { view: "jibun", tab: "quotes" },
  favorites: { view: "jibun", tab: "favorites" },
  profile: { view: "jibun", tab: "profile" },
  bucketList: { view: "korekara", tab: "bucketList" },
  legacy: { view: "korekara", tab: "legacy" },
};

export const parseRoute = (hash: string): Route => {
  const [head, tab] = hash.replace(/^#\/?/, "").split("/");
  if (head === "kiroku" || head === "body" || head === "settings") return { view: head };
  if (head === "jibun" || head === "korekara") {
    const tabs = HUB_TABS[head];
    return { view: head, tab: tabs.some((t) => t.key === tab) ? tab : tabs[0].key };
  }
  return OLD_ROUTES[head] ?? { view: "home" };
};

export const routeToHash = (r: Route): string => (r.view === "home" ? "" : `#/${r.view}${r.tab ? `/${r.tab}` : ""}`);
