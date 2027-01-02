// src/hooks/useBackClose.ts
//
// Android実機で「戻るボタン」を押すとブラウザ/PWAごと閉じてしまう問題への対処。
// このアプリは画面遷移をURL（ブラウザの履歴）ではなくReactのstateで行っているため、
// 何もしないと戻るボタンを押しても戻れる履歴が無く、そのままアプリが終了してしまう。
//
// 使い方: 「開いている/閉じている」を表すbooleanと、閉じる処理を渡すだけ。
//
//   useBackClose(selectedId !== null, () => setSelectedId(null));
//
// isOpenがtrueの間、履歴を1つ積んでおく。戻るボタンが押されて履歴が1つ消費されたら
// （popstate）、渡した関数を呼んでアプリ側の表示も1段階戻す。
// アプリ内の「×」ボタンなどプログラムで閉じた場合は、積んでおいた履歴をこちらで
// 消費しておく（放っておくと無駄な履歴だけが残り、次の戻るボタンが1回空振りする）。
//
// 同じ画面の中で複数箇所（一覧→詳細、詳細→編集モーダル、など）がこのフックを使っても、
// 開いた順に積まれたスタックとして扱うので、戻るボタンは常に一番手前のものだけを閉じる。

import { useEffect, useRef } from "react";

type StackEntry = { close: () => void; /** 開いた時刻（event.timeStamp と同じ時計） */ at: number; /** まだ履歴を積んでいない（前の片付けの「戻る」が終わるのを待っている） */ late?: boolean };

const stack: StackEntry[] = [];
let listenerAttached = false;
let ignoreNextPopStateCount = 0;
/** これからまとめて戻る枚数（dropHistory） */
let closing = 0;
/** いま届いている popstate が片付けの「戻る」だったか。App の listener がこのあとに呼ばれても分かるように、同じ流れの間だけ立てておく */
let consumedProgrammatic = false;

const push = (): void => window.history.pushState({ mymeBack: true }, "");
/** 片付けの「戻る」が終わったので、待っていた分を積む */
function pushLate(): void {
  for (const e of stack) {
    if (!e.late) continue;
    e.late = false;
    push();
  }
}

function ensureListener(): void {
  if (listenerAttached) return;
  listenerAttached = true;

  window.addEventListener("popstate", (e) => {
    // history.back() をこちら側（プログラムによる close）から呼んだ分は、
    // 本物の「戻るボタン」ではないので読み飛ばす。
    if (ignoreNextPopStateCount > 0) {
      ignoreNextPopStateCount -= 1;
      if (ignoreNextPopStateCount === 0) pushLate();
      // App の listener がこちらより後に呼ばれると、数が0に戻っていて本物の戻るに見えてしまい、
      // 下のタブで移った先から元の画面へ引き戻されていた（じぶんの箱を開いたまま別のタブを押すと1回目が効かない：2026-12-20）
      consumedProgrammatic = true;
      setTimeout(() => {
        consumedProgrammatic = false;
      }, 0);
      return;
    }
    // この「戻る」で出てきた画面が、見ていた所を開き直した分は閉じない（App が先に画面を替えると、もう積まれている。2027-01-03）
    if (stack.length > 0 && stack[stack.length - 1].at > e.timeStamp) return;
    const top = stack.pop();
    top?.close();
  });
}

/** useBackClose 自身が片付けのために戻した（本物の戻るボタンではない）ところか。App の画面切り替えが読む */
export function isProgrammaticBack(): boolean {
  return ignoreNextPopStateCount > 0 || consumedProgrammatic;
}

/** シートや詳細が1つでも開いているか */
export const isSheetOpen = (): boolean => stack.length > 0;

/** 画面ごと離れるとき：開いているシートや奥の画面の枚数を返して、数えるのをやめる（App がその分もまとめて戻る） */
export const leaveSheets = (): number => stack.splice(0).filter((e) => !e.late).length;

/** 同時に閉じた枚数。1枚ずつ history.back() を続けて呼ぶと、まとめて1回しか戻らないことがあるので、一度に戻る */
function dropHistory(): void {
  closing += 1;
  if (closing > 1) return;
  ignoreNextPopStateCount += 1; // まとめて戻っても、popstate は1回
  queueMicrotask(() => {
    const n = closing;
    closing = 0;
    window.history.go(-n);
  });
}

export function useBackClose(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    ensureListener();

    const entry: StackEntry = { close: () => onCloseRef.current(), at: performance.now() };
    stack.push(entry);
    // 片付けの「戻る」は少しあとに効く。その前に積むと、積んだ分まで飛びこえて戻り、次の「戻る」でアプリごと閉じることがあった
    //（検索から記録を開いた時。2026-12-30）。終わるのを待ってから積む
    if (ignoreNextPopStateCount > 0 && closing === 0) entry.late = true;
    else push();

    return () => {
      // 戻るボタンで既に消費済み（スタックから抜けている）なら何もしない。
      const index = stack.lastIndexOf(entry);
      if (index === -1) return;

      // 戻るボタン以外で閉じられた場合: 積んでおいた履歴をこちらで片付ける。
      stack.splice(index, 1);
      if (!entry.late) dropHistory();
    };
  }, [isOpen]);
}
