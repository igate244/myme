// src/components/HubContext.tsx — 「じぶん」「これから」の中の画面（好きなもの・真理図鑑・やりたいこと一覧など）を開いたとき、
// 戻るボタンに親の名前（じぶん / これから）を出すための受け渡し。
// 2026-12-19（仕組み3・見た目C）でタブの切り替えはやめ、親のページから各画面を開く形にした。
import { createContext, useContext } from "react";

export type HubInfo = {
  /** 戻るボタンの文字（「じぶん」など） */
  backLabel: string;
};

export const HubContext = createContext<HubInfo | null>(null);

export const useHub = (): HubInfo | null => useContext(HubContext);
