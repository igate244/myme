// src/App.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { isProgrammaticBack, leaveSheets } from "./hooks/useBackClose";
import { onLongAway } from "./startAt";
import { useKeyboardClass } from "./hooks/useKeyboardClass";
import { LifeStoreProvider, useLifeStore } from "./domain/LifeStoreContext";
import { appStore } from "./infrastructure/storageMode";
import { downloadJson } from "./utils/download";
import { toFileTimestamp } from "./utils/dateUtils";
import { parseRoute, routeToHash, type Route, type View } from "./views";

import { ErrorBoundary } from "./components/ErrorBoundary";
import KirokuSection from "./components/KirokuSection";
import JibunSection from "./components/JibunSection";
import KorekaraSection from "./components/KorekaraSection";
import HomeSection from "./components/home/HomeSection";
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
import AskHost from "./components/ask/AskHost";
import SaveNotice from "./components/SaveNotice";
import { LinkedAutoImport } from "./components/linked/LinkedAutoImport";
import { outerStyle, cardStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle, DANGER_COLOR, NAV_HEIGHT, BG_COLOR, TEXT_MAIN, TEXT_MUTED } from "./components/uiStyles";

// 記録の保存先（この端末 / クラウド）は端末ごとに覚えている。切り替えたらアプリを開き直す
const store = appStore();

// 2026-12-26 からホーム（開いたら最初に出る）は、写真（日記の入口）・からだ・ToDo・残高・知る（自分の説明書）と遺す（手紙）をまとめた画面。下のタブは ホーム／日記／年表／VISION／資産。
// ToDoの全部（#/todo）と「知る」（#/jibun、自分の説明書。前の名前は CORE）はホームの中から開く。知る・VISION のページから、今までの各画面（好きなもの・真理図鑑・名言・自己分析・やりたいこと一覧・手紙の一覧）を開く。
// 人物名鑑（→人間図鑑アプリ）とカウンター（→KEEP）は画面に出していないが、データは残してある。
// 写真を1枚に固定する前は keep/before-memo、写真のホームの前は keep/before-home2、ホームを作る前は keep/before-home。戻すときは、GitHub のその枝を main に戻して公開し直す（データはどちらの版でも読める）。
type Screen = React.FC<{ onBack: () => void }>;

/** ページ間の移動（タブのあるページに渡す） */
import { pressTabAgain, setHibiDate, type OpenFn } from "./navigation";

const SUB_SCREENS: Record<"jibun" | "korekara", Record<string, Screen>> = {
  jibun: { favorites: FavoritesSection, strategy: StrategySection, quotes: QuoteSection, profile: ProfileSection, legacy: LegacySection },
  korekara: { bucketList: BucketListSection },
};

const BACK_LABEL: Record<"jibun" | "korekara", string> = { jibun: "知る", korekara: "VISION" };

const centeredScreenStyle: React.CSSProperties = {
  height: "100dvh",
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  background: BG_COLOR,
  color: TEXT_MAIN,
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
        <p style={{ color: TEXT_MUTED, fontSize: "0.9rem", lineHeight: 1.7, marginTop: 0 }}>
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
/** depth：ホームから何枚重ねたか。「‹ホーム」やホームのタブで、まとめて戻るのに使う */
type NavState = { mymeNav?: boolean; depth?: number } | null;
const navState = (): NavState => window.history.state as NavState;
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
  const depth = useRef(navState()?.depth ?? 0);
  /** 重なった画面からタブを押したとき：1枚目まで戻ってから、この画面に置きかえる */
  const jump = useRef<Route | null>(null);

  useEffect(() => {
    // アドレスで直接ある画面を開いたときも、戻るボタンでホームに戻れるよう、手前にホームを積んでおく
    const first = routeFromHash();
    if (first.view !== "home" && !navState()?.mymeNav) {
      window.history.replaceState(null, "", homePath());
      window.history.pushState({ mymeNav: true, depth: 1 }, "", routeToHash(first));
      depth.current = 1;
    }
    // Android の戻るボタン（ブラウザの「戻る」）で画面を合わせる
    const sync = (): void => {
      // 開いていたシートを閉じたときの片付けの「戻る」では画面を変えない（アドレスだけ今の画面に合わせる）
      if (isProgrammaticBack()) {
        setTimeout(() => {
          const now = routeRef.current;
          if (routeToHash(now) !== window.location.hash) {
            if (now.view === "home") window.history.replaceState(null, "", homePath());
            else window.history.replaceState({ mymeNav: true, depth: depth.current }, "", routeToHash(now));
          }
        }, 0);
        return;
      }
      if (jump.current) {
        const to = jump.current;
        jump.current = null;
        depth.current = 1;
        window.history.replaceState({ mymeNav: true, depth: 1 }, "", routeToHash(to));
        setRoute(to);
        window.scrollTo(0, 0);
        return;
      }
      const next = routeFromHash();
      // シートの分の履歴には depth が無い。そのときは今のまま
      depth.current = next.view === "home" ? 0 : (navState()?.depth ?? depth.current);
      setRoute(next);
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
    depth.current += 1;
    window.history.pushState({ mymeNav: true, depth: depth.current }, "", routeToHash(next) || homePath());
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);

  /** 1つ手前へ戻る（設定など、どの画面からも開くもの） */
  const goBack = useCallback(() => {
    if (navState()?.mymeNav) {
      window.history.back();
    } else {
      window.history.replaceState(null, "", homePath());
      setRoute({ view: "home" });
    }
  }, []);

  /** ホームへ。重ねた分をまとめて戻る（置きかえると、あとで戻るボタンが空振りする） */
  const goHome = useCallback(() => {
    if (depth.current > 0) {
      window.history.go(-depth.current - leaveSheets());
      return;
    }
    window.history.replaceState(null, "", homePath());
    depth.current = 0;
    setRoute({ view: "home" });
    window.scrollTo(0, 0);
  }, []);

  // 長く離れて戻ってきたら、新しく開いたのと同じにホームから（2026-12-30 本人）
  useEffect(
    () =>
      onLongAway(() => {
        if (routeRef.current.view !== "home") goHome();
      }),
    [goHome],
  );

  /** 下のタブと、ホームの中のページ：ホームから出るときは積む、同じ高さどうしは置きかえる（戻るでホームに戻る） */
  const goNav = useCallback(
    (view: View) => {
      const now = routeRef.current;
      if (view === now.view && !now.tab) {
        pressTabAgain(view);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (view === "home") {
        goHome();
        return;
      }
      const next: Route = { view };
      if (now.view === "home") {
        push(next);
      } else if (depth.current > 1) {
        jump.current = next;
        window.history.go(1 - depth.current - leaveSheets());
      } else {
        window.history.replaceState(window.history.state, "", routeToHash(next));
        setRoute(next);
        window.scrollTo(0, 0);
      }
    },
    [goHome, push],
  );

  const open: OpenFn = useCallback(
    (view, tab) => {
      const now = routeRef.current;
      // 今の画面の上に重ねるもの（戻ると元の画面）。お金は、年表の「家計のまとめ」から開いたときだけ
      const over = view === "settings" || view === "body" || view === "stats" || view === "photos" || (view === "money" && now.view === "timeline");
      if (!tab && !over) {
        goNav(view);
        return;
      }
      // 知る・VISION の中の画面は、親のページを手前に置いてから開く（戻るで親に戻る）
      // ホームの「遺す」だけは、そのまま開いてホームへ戻る
      if (tab && now.view !== view && !(now.view === "home" && tab === "legacy")) {
        if (now.view === "home") push({ view });
        else {
          window.history.replaceState(window.history.state, "", routeToHash({ view }));
        }
      }
      push({ view, tab });
    },
    [goNav, push],
  );

  /** 親のページ（知る・VISION・日記）へ戻る */
  const backTo = useCallback(
    (view: "jibun" | "korekara" | "hibi") => {
      if (navState()?.mymeNav) window.history.back();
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
    body = <HomeSection onOpen={open} />;
    nav = "home";
  } else if (route.view === "todo") {
    // ToDoの全部と「知る」はホームの中（下のタブはホームのまま）
    body = <TodoSection onOpen={open} onBack={goHome} />;
    nav = "home";
  } else if (route.view === "timeline") {
    body = <KirokuSection onOpen={open} />;
    nav = "timeline";
  } else if (route.view === "jibun" || route.view === "korekara") {
    const parent = route.view;
    const Sub = route.tab ? SUB_SCREENS[parent][route.tab] : undefined;
    if (Sub) {
      body = (
        <HubContext.Provider value={{ backLabel: route.tab === "legacy" && depth.current === 1 ? "ホーム" : BACK_LABEL[parent] }}>
          <Sub key={route.tab} onBack={() => backTo(parent)} />
        </HubContext.Provider>
      );
    } else {
      body = parent === "jibun" ? <JibunSection onOpen={open} onBack={goHome} /> : <KorekaraSection onOpen={open} />;
      nav = parent === "jibun" ? "home" : parent;
    }
  } else if (route.view === "hibi") {
    body = <HibiSection onOpen={open} />;
    nav = "hibi";
  } else if (route.view === "body") {
    // からだは日記の中から開く（戻るで日記へ）。ホームの「昨夜の睡眠」から来たときは、ホームへ戻る
    body = (
      <HubContext.Provider value={{ backLabel: depth.current === 1 ? "ホーム" : "日記" }}>
        <BodySection onBack={() => backTo("hibi")} />
      </HubContext.Provider>
    );
  } else if (route.view === "photos") {
    // 写真の一覧も日々の中から開く。押した写真の日を日々で出す
    body = <PhotoGalleryPage onBack={() => backTo("hibi")} />;
  } else if (route.view === "money") {
    // 明細を押したらその日の日記へ（戻るとお金に戻れるように積む）
    body = (
      <MoneyPage
        onDiary={(date) => {
          setHibiDate(date);
          push({ view: "hibi" });
        }}
      />
    );
    nav = "money";
  } else if (route.view === "stats") {
    // 日記の分析も日々の中から開く
    body = <DiaryStatsPage onBack={() => backTo("hibi")} />;
  } else {
    body = <SettingsSection onBack={goBack} />;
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
      {/* AIに聞く（ホームの下の帯と、検索から開く） */}
      <AskHost onOpen={open} />
      <PersonHost onOpen={open} />
      {nav && (
        <>
          <div style={{ height: `calc(${NAV_HEIGHT}px + env(safe-area-inset-bottom))` }} />
          <BottomNav active={nav} joined={route.view === "home"} onSelect={goNav} />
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
