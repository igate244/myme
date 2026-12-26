// src/components/money/place.ts — 「資産」のタブの、どの画面を開くか
import type { Direction } from "../../domain/moneyInsight";

/** 年の画面の下半分 */
export type YearTab = "items" | "rows" | "big";
export type MoneyView =
  /** 1年の出入り。month を選ぶと、その場でその月になる */
  | { kind: "year"; month: number | null; tab: YearTab }
  | { kind: "item"; item: string; dir: Direction; month: number | null }
  | { kind: "fixed" }
  | { kind: "balance"; of: "bank" | "all" }
  | { kind: "event"; id: string | null }
  | { kind: "summary" };

export interface Place {
  year: number | null;
  bank: string | null;
  /** 開いている順（最後のものが今の画面） */
  views: MoneyView[];
}

const TOP: Place = { year: null, bank: null, views: [] };
let place: Place = TOP;
/** 日記を見て戻ってきたとき・年表から来たときだけ、続きの画面を開く（1回読んだら消える。タブから開いたら、いつも最初の画面） */
export const takePlace = (): Place => {
  const p = place;
  place = TOP;
  return p;
};
export const keepPlace = (p: Place): void => {
  place = p;
};
/** 年表から、その年のまとめを開く */
export const aimSummary = (year: number): void => {
  place = { year, bank: null, views: [{ kind: "summary" }] };
};
