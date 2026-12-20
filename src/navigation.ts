// src/navigation.ts — ホームの「書く」から、開いた先ですぐ新規入力を出すための受け渡し
//
// 開く前に setNewIntent("truth") などをしておくと、開いた画面が最初の表示で takeNewIntent("truth") を読んで
// 追加のシートを開く。1回読んだら消える。
export type NewIntent = "life" | "growth" | "truth" | "quote" | "favorite" | "bucket" | "letter" | "todo" | "diary" | "voice" | "coreReview";

let pending: NewIntent | null = null;

// ホームのアイコンを長押ししたときのメニュー（app.webmanifest の shortcuts）から開いたとき：?new=diary / ?new=todo
// 読んだらアドレスから消す（再読み込みで何度も開かないように）
if (typeof window !== "undefined" && typeof window.location !== "undefined") {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromShortcut = params.get("new");
    if (fromShortcut === "diary" || fromShortcut === "todo" || fromShortcut === "voice") {
      pending = fromShortcut;
      params.delete("new");
      const q = params.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
    }
  } catch {
    /* 読めなくてもふつうに開く */
  }
}

export const setNewIntent = (intent: NewIntent): void => {
  pending = intent;
};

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

/** ページ間の移動（"home" は年表）。App が作って、タブのあるページに渡す */
export type OpenFn = (view: import("./views").View, tab?: string) => void;
