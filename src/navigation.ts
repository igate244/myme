// src/navigation.ts — ホームの「書く」から、開いた先ですぐ新規入力を出すための受け渡し
//
// 開く前に setNewIntent("truth") などをしておくと、開いた画面が最初の表示で takeNewIntent("truth") を読んで
// 追加のシートを開く。1回読んだら消える。
export type NewIntent = "life" | "growth" | "truth" | "quote" | "favorite" | "bucket" | "letter" | "todo" | "diary";

let pending: NewIntent | null = null;

export const setNewIntent = (intent: NewIntent): void => {
  pending = intent;
};

export const takeNewIntent = (intent: NewIntent): boolean => {
  if (pending !== intent) return false;
  pending = null;
  return true;
};

/** ページ間の移動（"home" は年表）。App が作って、タブのあるページに渡す */
export type OpenFn = (view: import("./views").View, tab?: string) => void;
