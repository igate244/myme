// src/App.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { isProgrammaticBack } from "./hooks/useBackClose";
import { useKeyboardClass } from "./hooks/useKeyboardClass";
import { LifeStoreProvider, useLifeStore } from "./domain/LifeStoreContext";
import { appStore } from "./infrastructure/storageMode";
import { downloadJson } from "./utils/download";
import { toFileTimestamp } from "./utils/dateUtils";
import { parseRoute, routeToHash, type Route } from "./views";

import { ErrorBoundary } from "./components/ErrorBoundary";
import KirokuSection from "./components/KirokuSection";
import JibunSection from "./components/JibunSection";
import KorekaraSection from "./components/KorekaraSection";
import TodoSection from "./components/TodoSection";
import HibiSection from "./components/HibiSection";
import BottomNav, { type NavKey } from "./components/BottomNav";
import SettingsSection from "./components/SettingsSection";
import { HubContext } from "./components/HubContext";
import BucketListSection from "./components/BucketListSection";
import StrategySection from "./components/StrategySection";
import QuoteSection from "./components/QuoteSection";
import ProfileSection from "./components/ProfileSection";
import LegacySection from "./components/LegacySection";
import DiaryStatsPage from "./components/hibi/DiaryStatsPage";
import PhotoGalleryPage from "./components/hibi/PhotoGalleryPage";
import MoneyPage from "./components/money/MoneyPage";
import BodySection from "./components/BodySection";
import FavoritesSection from "./components/FavoritesSection";
import AuthScreen from "./components/AuthScreen";
import { AutoBackupManager } from "./components/AutoBackupManager";
import { DriveAutoReconnect } from "./components/DriveAutoReconnect";
import PersonHost from "./components/people/PersonHost";
import SearchHost from "./components/search/SearchHost";
import SaveNotice from "./components/SaveNotice";
import { LinkedAutoImport } from "./components/linked/LinkedAutoImport";
import { outerStyle, cardStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, DANGER_COLOR, NAV_HEIGHT } from "./components/uiStyles";

// 記録の保存先（この端末 / クラウド）は端末ごとに覚えている。切り替えたらアプリを開き直す
const store = appStore();

// 2026-12-19（仕組み3・見た目C）。12-20 からホーム（開いたら最初に出る）は「やること」。下のタブは やること／年表／これから（家族の未来年表）／じぶん（自分の説明書）／からだ。
// じぶん・これからのページから、今までの各画面（好きなもの・真理図鑑・名言・自己分析・やりたいこと一覧・手紙の一覧）を開く。
// 人物名鑑（→人間図鑑アプリ）とカウンター（→KEEP）は画面に出していないが、データは残してある。
// この前の見た目に戻すときは、GitHub の枝 keep/before-redesign を main に戻して公開し直す（データはどちらの版でも読める）。
type Screen = React.FC<{ onBack: () => void }>;

/** ページ間の移動（タブのあるページに渡す） */
import { setHibiDate, type OpenFn } from "./navigation";

const SUB_SCREENS: Record<"jibun" | "korekara", Record<string, Screen>> = {
  jibun: { favorites: FavoritesSection, strategy: StrategySection, quotes: QuoteSection, profile: ProfileSection, legacy: LegacySection },
  korekara: { bucketList: BucketListSection },
};

const BACK_LABEL: Record<"jibun" | "korekara", string> = { jibun: "CORE", korekara: "VISION" };

const centeredScreenStyle: React.CSSProperties = {
  height: "100dvh",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  background: "#14130f",
  color: "#ece6da",
};

/** 画面が落ちたときの受け皿。データの書き出しだけはできるようにしておく。 */
const CrashScreen: React.FC<{ error: Error; onReset: () => void }> = ({ error, onReset }) => {
  const { user } = useAuth();
  const lifeStore = useLifeStore();
  const [exporting, setExporting] = useState(false);

  const handleExport = async (): Promise<void> => {
    if (!user) return;
    try {
      setExporting(true);
      const data = await lifeStore.exportAllData(true);
      downloadJson(`MYME_Rescue_${toFileTimestamp()}.json`, data);
    } catch (exportError) {
      console.error("書き出しに失敗しました", exportError);
      window.alert("書き出しに失敗しました");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ ...outerStyle, justifyContent: "center", padding: 16 }}>
      <div style={{ ...cardStyle, maxWidth: 480 }}>
        <h2 style={{ ...sectionTitleStyle, marginBottom: 12 }}>表示中に問題が起きました</h2>
        <p style={{ color: "#8f877a", fontSize: "0.9rem", lineHeight: 1.7, marginTop: 0 }}>
          記録したデータはこの端末に残っています。念のため書き出してから開き直してください。
        </p>
        <pre
          style={{
            background: "rgba(0,0,0,0.35)", color: DANGER_COLOR, fontSize: "0.75rem",
            padding: 12, borderRadius: 8, overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-word",
          }}
        >
          {error.message}
        </pre>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
          {user && (
            <button type="button" onClick={() => void handleExport()} disabled={exporting} style={primaryButtonStyle}>
              {exporting ? "書き出し中..." : "データを書き出す"}
            </button>
          )}
          <button type="button" onClick={onReset} style={secondaryButtonStyle}>
            画面に戻る
          </button>
          <button type="button" onClick={() => window.location.reload()} style={secondaryButtonStyle}>
            アプリを開き直す
          </button>
        </div>
      </div>
    </div>
  );
};

const routeFromHash = (): Route => parseRoute(window.location.hash);
const homePath = (): string => window.location.pathname + window.location.search;

const AppContent: React.FC = () => {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<Route>(routeFromHash);
  useKeyboardClass();
  // 最初の画面を出したあと、ほかのタブの分も裏で読んでおく（開いたときにすぐ出る）
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => store.warmUp(), 1500);
    return () => clearTimeout(t);
  }, [user]);
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    // アドレスで直接ある画面を開いたときも、戻るボタンでホームに戻れるよう、手前にホームを積んでおく
    const first = routeFromHash();
    if (first.view !== "home" && !(window.history.state as { mymeNav?: boolean } | null)?.mymeNav) {
      window.history.replaceState(null, "", homePath());
      window.history.pushState({ mymeNav: true }, "", routeToHash(first));
    }
    // Android の戻るボタン（ブラウザの「戻る」）で画面を合わせる
    const sync = (): void => {
      // 開いていたシートを閉じたときの片付けの「戻る」では画面を変えない（アドレスだけ今の画面に合わせる）
      if (isProgrammaticBack()) {
        setTimeout(() => {
          const now = routeRef.current;
          if (routeToHash(now) !== window.location.hash) {
            window.history.replaceState(window.history.state, "", now.view === "home" ? homePath() : routeToHash(now));
          }
        }, 0);
        return;
      }
      setRoute(routeFromHash());
    };
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  /** 新しい画面を開く（戻るで戻れる） */
  const push = useCallback((next: Route) => {
    window.history.pushState({ mymeNav: true }, "", routeToHash(next) || homePath());
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);

  const goHome = useCallback(() => {
    if ((window.history.state as { mymeNav?: boolean } | null)?.mymeNav) {
      window.history.back();
    } else {
      window.history.replaceState(null, "", homePath());
      setRoute({ view: "home" });
    }
  }, []);

  /** 下のタブ：ホームから出るときは積む、タブ同士は置きかえる（戻るでホームに戻る） */
  const goNav = useCallback(
    (key: NavKey) => {
      const now = routeRef.current;
      if (key === now.view && !now.tab) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (key === "home") {
        // 下の画面（真理図鑑など）から年表へ：いったん全部閉じてホームへ
        window.history.replaceState(null, "", homePath());
        setRoute({ view: "home" });
        window.scrollTo(0, 0);
        return;
      }
      const next: Route = { view: key };
      if (now.view === "home") {
        push(next);
      } else {
        window.history.replaceState(window.history.state, "", routeToHash(next));
        setRoute(next);
        window.scrollTo(0, 0);
      }
    },
    [push],
  );

  const open: OpenFn = useCallback(
    (view, tab) => {
      if (view === "home") {
        goNav("home");
        return;
      }
      const now = routeRef.current;
      if (!tab && view !== "settings" && view !== "body" && view !== "stats" && view !== "photos" && view !== "money") {
        goNav(view as NavKey);
        return;
      }
      // じぶん・これからの中の画面は、親のページを手前に置いてから開く（戻るで親に戻る）
      if (tab && now.view !== view) {
        if (now.view === "home") push({ view });
        else {
          window.history.replaceState(window.history.state, "", routeToHash({ view }));
        }
      }
      push({ view, tab });
    },
    [goNav, push],
  );

  /** 親のページ（じぶん・これから）へ戻る */
  const backTo = useCallback(
    (view: "jibun" | "korekara" | "hibi" | "timeline") => {
      if ((window.history.state as { mymeNav?: boolean } | null)?.mymeNav) window.history.back();
      else {
        window.history.replaceState(window.history.state, "", routeToHash({ view }));
        setRoute({ view });
      }
    },
    [],
  );

  if (loading) return <div style={centeredScreenStyle}>読み込み中…</div>;
  if (!user) return <AuthScreen />;
  store.start(user.uid);

  let body: React.ReactNode;
  let nav: NavKey | null = null;
  if (route.view === "home") {
    body = <TodoSection onOpen={open} />;
    nav = "home";
  } else if (route.view === "timeline") {
    body = <KirokuSection onOpen={open} />;
    nav = "timeline";
  } else if (route.view === "jibun" || route.view === "korekara") {
    const parent = route.view;
    const Sub = route.tab ? SUB_SCREENS[parent][route.tab] : undefined;
    if (Sub) {
      body = (
        <HubContext.Provider value={{ backLabel: BACK_LABEL[parent] }}>
          <Sub key={route.tab} onBack={() => backTo(parent)} />
        </HubContext.Provider>
      );
    } else {
      body = parent === "jibun" ? <JibunSection onOpen={open} /> : <KorekaraSection onOpen={open} />;
      nav = parent;
    }
  } else if (route.view === "hibi") {
    body = <HibiSection onOpen={open} />;
    nav = "hibi";
  } else if (route.view === "body") {
    // からだは日々の中から開く（戻るで日々へ）
    body = (
      <HubContext.Provider value={{ backLabel: "日記" }}>
        <BodySection onBack={() => backTo("hibi")} />
      </HubContext.Provider>
    );
  } else if (route.view === "photos") {
    // 写真の一覧も日々の中から開く。押した写真の日を日々で出す
    body = <PhotoGalleryPage onBack={() => backTo("hibi")} />;
  } else if (route.view === "money") {
    // 家計は年表の右上から開く。明細を押したらその日の日記へ（戻ると家計に戻れるように積む）
    body = (
      <MoneyPage
        onBack={() => backTo("timeline")}
        onDiary={(date) => {
          setHibiDate(date);
          push({ view: "hibi" });
        }}
      />
    );
  } else if (route.view === "stats") {
    // 日記の分析も日々の中から開く
    body = <DiaryStatsPage onBack={() => backTo("hibi")} />;
  } else {
    body = <SettingsSection onBack={goHome} />;
  }

  return (
    <>
      {/* 画面には出ないが裏で定期バックアップを動かす */}
      <AutoBackupManager />
      <DriveAutoReconnect />
      <LinkedAutoImport />
      <SaveNotice />
      {body}
      {/* 人のページ（日記の名前・日記の「人」から開く） */}
      {/* 全部まとめて検索（各画面の虫めがねから開く。人のページはこの上に重なる） */}
      <SearchHost onOpen={open} />
      <PersonHost onOpen={open} />
      {nav && (
        <>
          <div style={{ height: `calc(${NAV_HEIGHT}px + env(safe-area-inset-bottom))` }} />
          <BottomNav active={nav} onSelect={goNav} />
        </>
      )}
    </>
  );
};

const App: React.FC = () => (
  <AuthProvider>
    <LifeStoreProvider store={store}>
      <ErrorBoundary renderFallback={(error, reset) => <CrashScreen error={error} onReset={reset} />}>
        <AppContent />
      </ErrorBoundary>
    </LifeStoreProvider>
  </AuthProvider>
);

export default App;
