// src/views.ts — 画面の識別子とアドレス（#/〇〇）
//
// 2026-12-19（仕組み3・見た目C）：ホーム＝家族の年表。下のタブで やること／これから／じぶん／からだ（やることは 12-20 追加、#/todo）。
// じぶん・これからは1ページ（自分の説明書・家族の未来年表）で、そこから今までの各画面を開く。
//   #/jibun           自分の説明書
//   #/jibun/strategy  真理図鑑（ほか favorites / quotes / profile）
//   #/korekara        家族の未来年表
//   #/korekara/legacy 手紙の一覧（ほか bucketList）
export type SectionView = "todo" | "jibun" | "korekara" | "body" | "settings";

export type View = "home" | SectionView;

export type Route = { view: View; tab?: string };

export const SUB_SCREENS: Record<"jibun" | "korekara", Array<{ key: string; label: string }>> = {
  jibun: [
    { key: "favorites", label: "好きなもの" },
    { key: "strategy", label: "真理図鑑" },
    { key: "quotes", label: "名言" },
    { key: "profile", label: "自己分析" },
  ],
  korekara: [
    { key: "bucketList", label: "やりたいこと一覧" },
    { key: "legacy", label: "手紙の一覧" },
  ],
};

/** 前のアドレス（#/strategy、#/kiroku など）も、新しい場所で開けるようにする */
const OLD_ROUTES: Record<string, Route> = {
  kiroku: { view: "home" },
  lifeLog: { view: "home" },
  growth: { view: "home" },
  strategy: { view: "jibun", tab: "strategy" },
  quotes: { view: "jibun", tab: "quotes" },
  favorites: { view: "jibun", tab: "favorites" },
  profile: { view: "jibun", tab: "profile" },
  bucketList: { view: "korekara", tab: "bucketList" },
  legacy: { view: "korekara", tab: "legacy" },
};

export const parseRoute = (hash: string): Route => {
  const [head, tab] = hash.replace(/^#\/?/, "").split("/");
  if (head === "todo" || head === "body" || head === "settings") return { view: head };
  if (head === "jibun" || head === "korekara") {
    return SUB_SCREENS[head].some((t) => t.key === tab) ? { view: head, tab } : { view: head };
  }
  return OLD_ROUTES[head] ?? { view: "home" };
};

export const routeToHash = (r: Route): string => (r.view === "home" ? "" : `#/${r.view}${r.tab ? `/${r.tab}` : ""}`);
