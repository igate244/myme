// src/views.ts — 画面の識別子とアドレス（#/〇〇）
//
// 2026-12-26 から開いたら最初に出るのは「ホーム」（日記・今日のToDo・残高・知る・遺す）。下のタブは ホーム／日記／年表／VISION／資産。
//   （なし）          ホーム
//   #/hibi            日記　　#/timeline 年表　　#/money 資産　　#/korekara VISION（家族の未来年表）
//   #/todo            ToDoの全部（ホームから）
//   #/jibun           知る（自分の説明書。ホームから。前の名前は CORE）
//   #/jibun/strategy  真理図鑑（ほか favorites / quotes / profile / legacy）
//   #/korekara/legacy 手紙の一覧（ほか bucketList）
export type SectionView = "todo" | "timeline" | "hibi" | "jibun" | "korekara" | "body" | "stats" | "photos" | "money" | "settings";

export type View = "home" | SectionView;

export type Route = { view: View; tab?: string };

export const SUB_SCREENS: Record<"jibun" | "korekara", Array<{ key: string; label: string }>> = {
  jibun: [
    { key: "favorites", label: "好きなもの" },
    { key: "strategy", label: "真理図鑑" },
    { key: "quotes", label: "名言" },
    { key: "profile", label: "自己分析" },
    // 手紙の一覧は「知る」へ（2026-12-22 本人の指定）
    { key: "legacy", label: "手紙の一覧" },
  ],
  korekara: [{ key: "bucketList", label: "やりたいこと一覧" }],
};

/** 前のアドレス（#/strategy、#/kiroku など）も、新しい場所で開けるようにする */
const OLD_ROUTES: Record<string, Route> = {
  kiroku: { view: "timeline" },
  lifeLog: { view: "timeline" },
  growth: { view: "timeline" },
  strategy: { view: "jibun", tab: "strategy" },
  quotes: { view: "jibun", tab: "quotes" },
  favorites: { view: "jibun", tab: "favorites" },
  profile: { view: "jibun", tab: "profile" },
  bucketList: { view: "korekara", tab: "bucketList" },
  legacy: { view: "jibun", tab: "legacy" },
};

export const parseRoute = (hash: string): Route => {
  const [head, tab] = hash.replace(/^#\/?/, "").split("/");
  if (head === "todo" || head === "timeline" || head === "hibi" || head === "body" || head === "stats" || head === "photos" || head === "money" || head === "settings") return { view: head };
  if (head === "korekara" && tab === "legacy") return { view: "jibun", tab: "legacy" };
  if (head === "jibun" || head === "korekara") {
    return SUB_SCREENS[head].some((t) => t.key === tab) ? { view: head, tab } : { view: head };
  }
  return OLD_ROUTES[head] ?? { view: "home" };
};

export const routeToHash = (r: Route): string => (r.view === "home" ? "" : `#/${r.view}${r.tab ? `/${r.tab}` : ""}`);
