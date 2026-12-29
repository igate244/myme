// src/navigation.ts — ホームの「書く」から、開いた先ですぐ新規入力を出すための受け渡し
//
// 開く前に setNewIntent("truth") などをしておくと、開いた画面が最初の表示で takeNewIntent("truth") を読んで
// 追加のシートを開く。1回読んだら消える。
import type { HitTarget } from "./domain/search";

export type NewIntent = "life" | "growth" | "work" | "truth" | "quote" | "favorite" | "bucket" | "letter" | "todo" | "diary" | "voice" | "photo" | "coreReview";

let pending: NewIntent | null = null;

// ホームのアイコンを長押ししたときのメニュー（app.webmanifest の shortcuts）と、スマホに置いたウィジェット（中継アプリの DiaryWidget）から開いたとき：?new=diary / voice / photo / todo
// 読んだらアドレスから消す（再読み込みで何度も開かないように）
if (typeof window !== "undefined" && typeof window.location !== "undefined") {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromShortcut = params.get("new");
    if (fromShortcut === "diary" || fromShortcut === "todo" || fromShortcut === "voice" || fromShortcut === "photo") {
      pending = fromShortcut;
      params.delete("new");
      const q = params.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
    }
  } catch {
    /* 読めなくてもふつうに開く */
  }
}

const intentListeners = new Set<() => void>();
export const setNewIntent = (intent: NewIntent): void => {
  pending = intent;
  intentListeners.forEach((fn) => fn());
};
/** もう開いている画面に頼まれたとき（年表のタブの中で、反対の面のものを選んだとき） */
export const onIntent = (fn: () => void): (() => void) => {
  intentListeners.add(fn);
  return () => {
    intentListeners.delete(fn);
  };
};

/** 受け取らずに見るだけ（どちらの面を出すか決めるとき） */
export const peekNewIntent = (): NewIntent | null => pending;

export const takeNewIntent = (intent: NewIntent): boolean => {
  if (pending !== intent) return false;
  pending = null;
  return true;
};

/** 日々を開いたときに最初に出す日（写真の一覧から、その日へ飛ぶため）。1回読んだら消える */
let pendingDate: string | null = null;
const hibiJumpers = new Set<(date: string) => void>();
export const setHibiDate = (date: string): void => {
  pendingDate = date;
  // 日記の画面がもう開いていれば、そのままその日へ（人のページから日記へ飛ぶとき：2026-12-21）
  if (hibiJumpers.size > 0) {
    pendingDate = null;
    hibiJumpers.forEach((fn) => fn(date));
  }
};
export const onHibiJump = (fn: (date: string) => void): (() => void) => {
  hibiJumpers.add(fn);
  return () => hibiJumpers.delete(fn);
};
export const takeHibiDate = (): string | null => {
  const d = pendingDate;
  pendingDate = null;
  return d;
};

/** からだを、その日の睡眠・歩数・スマホのページから始める（ホームの睡眠の点・歩数・使用時間から）。1回読んだら消える */
export type BodyStart = { date: string; what: "sleep" | "steps" | "phone" | "condition" };
let pendingBody: BodyStart | null = null;
export const setBodyStart = (start: BodyStart): void => {
  pendingBody = start;
};
export const takeBodyStart = (): BodyStart | null => {
  const s = pendingBody;
  pendingBody = null;
  return s;
};

/** ページ間の移動。App が作って、タブのあるページに渡す */
export type OpenFn = (view: import("./views").View, tab?: string) => void;

/** 日記の欄を押してホームから書きに来たとき、書かずに閉じたらホームへ戻す（1回読んだら消える） */
let fromHome = false;
export const markFromHome = (): void => {
  fromHome = true;
};
export const takeFromHome = (): boolean => {
  const v = fromHome;
  fromHome = false;
  return v;
};

/** 今いるタブをもう一度押したとき（お金の奥の画面なら、最初の画面に戻る） */
const tabAgain = new Set<(view: string) => void>();
export const pressTabAgain = (view: string): void => tabAgain.forEach((fn) => fn(view));
export const onTabAgain = (fn: (view: string) => void): (() => void) => {
  tabAgain.add(fn);
  return () => {
    tabAgain.delete(fn);
  };
};

/** 検索で選んだものを、その画面で開くための受け渡し（2026-12-25）。画面は useTarget で受け取る */
let pendingTarget: HitTarget | null = null;
const targetListeners = new Set<() => void>();
export const setTarget = (target: HitTarget): void => {
  pendingTarget = target;
  targetListeners.forEach((fn) => fn());
};
export const onTarget = (fn: () => void): (() => void) => {
  targetListeners.add(fn);
  return () => targetListeners.delete(fn);
};
/** 受け取らずに種類だけ見る（どちらの面を出すか決めるとき） */
export const peekTarget = (): HitTarget["type"] | null => pendingTarget?.type ?? null;
/** types のどれかなら受け取る（1回受け取ったら消える） */
export const takeTarget = (types: ReadonlyArray<HitTarget["type"]>): HitTarget | null => {
  if (!pendingTarget || !types.includes(pendingTarget.type)) return null;
  const t = pendingTarget;
  pendingTarget = null;
  return t;
};
