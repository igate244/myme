// src/components/HubContext.tsx — 「じぶん」「これから」のように、複数の画面をタブで切り替える入口
//
// タブの中身は今までの各画面（真理図鑑・名言など）をそのまま使う。
// 各画面の SectionHeader がこの情報を読んで、入口の名前・戻る・タブを上に出す。
import { createContext, useContext } from "react";

export type HubTab = { key: string; label: string };

export type HubInfo = {
  title: string;
  color: string;
  tabs: HubTab[];
  active: string;
  onSelect: (key: string) => void;
};

export const HubContext = createContext<HubInfo | null>(null);

export const useHub = (): HubInfo | null => useContext(HubContext);
