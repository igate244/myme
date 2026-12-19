// src/App.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { isProgrammaticBack } from "./hooks/useBackClose";
import { LifeStoreProvider, useLifeStore } from "./domain/LifeStoreContext";
import { createAppStore } from "./infrastructure/storageMode";
import { downloadJson } from "./utils/download";
import { toFileTimestamp } from "./utils/dateUtils";
import { HUB_TABS, parseRoute, routeToHash, type Route, type SectionView } from "./views";

import { ErrorBoundary } from "./components/ErrorBoundary";
import HomeMenu from "./components/HomeMenu";
import KirokuSection from "./components/KirokuSection";
import SettingsSection from "./components/SettingsSection";
import { HubContext } from "./components/HubContext";
import BucketListSection from "./components/BucketListSection";
import StrategySection from "./components/StrategySection";
import QuoteSection from "./components/QuoteSection";
import ProfileSection from "./components/ProfileSection";
import LegacySection from "./components/LegacySection";
import BodySection from "./components/BodySection";
import FavoritesSection from "./components/FavoritesSection";
import AuthScreen from "./components/AuthScreen";
import { AutoBackupManager } from "./components/AutoBackupManager";
import { outerStyle, cardStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, DANGER_COLOR, SECTION_COLORS } from "./components/uiStyles";

// 記録の保存先（この端末 / クラウド）は端末ごとに覚えている。切り替えたらアプリを開き直す
const store = createAppStore();

// 2026-12-19 作り直し：入口は「きろく・じぶん・これから」＋からだ・設定。
// じぶん・これからの中身は今までの各画面をタブで切り替えて使う。
// 人物名鑑（→人間図鑑アプリ）とカウンター（→KEEP）は画面に出していないが、データは残してある。
type Screen = React.FC<{ onBack: () => void }>;

const SINGLE: Record<"kiroku" | "body" | "settings", Screen> = {
  kiroku: KirokuSection,
  body: BodySection,
  settings: SettingsSection,
};

const HUB_SCREENS: Record<"jibun" | "korekara", Record<string, Screen>> = {
  jibun: { favorites: FavoritesSection, strategy: StrategySection, quotes: QuoteSection, profile: ProfileSection },
  korekara: { bucketList: BucketListSection, legacy: LegacySection },
};

const HUB_INFO: Record<"jibun" | "korekara", { title: string; color: string }> = {
  jibun: { title: "じぶん", color: SECTION_COLORS.strategy },
  korekara: { title: "これから", color: SECTION_COLORS.bucketList },
};

const centeredScreenStyle: React.CSSProperties = {
  height: "100dvh",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  background: "#111214",
  color: "#e8e6e3",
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
      const data = await lifeStore.exportAllData(user.uid);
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
        <p style={{ color: "#8b8a87", fontSize: "0.9rem", lineHeight: 1.7, marginTop: 0 }}>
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

  const open = useCallback((view: SectionView, tab?: string) => {
    const next = parseRoute(routeToHash({ view, tab }));
    window.history.pushState({ mymeNav: true }, "", routeToHash(next));
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);

  /** じぶん・これからの中のタブ切り替え（履歴は増やさない。戻るとホームへ） */
  const selectTab = useCallback((tab: string) => {
    const next = { ...routeRef.current, tab };
    window.history.replaceState(window.history.state, "", routeToHash(next));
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

  if (loading) return <div style={centeredScreenStyle}>読み込み中…</div>;
  if (!user) return <AuthScreen />;

  let body: React.ReactNode;
  if (route.view === "home") {
    body = <HomeMenu onSelect={open} />;
  } else if (route.view === "jibun" || route.view === "korekara") {
    const hub = route.view;
    const tab = route.tab ?? HUB_TABS[hub][0].key;
    const Screen = HUB_SCREENS[hub][tab] ?? HUB_SCREENS[hub][HUB_TABS[hub][0].key];
    body = (
      <HubContext.Provider value={{ ...HUB_INFO[hub], tabs: HUB_TABS[hub], active: tab, onSelect: selectTab }}>
        <Screen key={tab} onBack={goHome} />
      </HubContext.Provider>
    );
  } else {
    const Screen = SINGLE[route.view];
    body = <Screen onBack={goHome} />;
  }

  return (
    <>
      {/* 画面には出ないが裏で定期バックアップを動かす */}
      <AutoBackupManager />
      {body}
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
