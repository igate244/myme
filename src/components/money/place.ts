// src/components/money/place.ts — 家計の画面のどこを見ていたか（日記を見て戻ってきたときに、同じ所から続ける）
import type { Direction } from "../../domain/moneyInsight";

export type MoneyView =
  | { kind: "month"; month: number }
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

let place: Place = { year: null, bank: null, views: [] };
export const readPlace = (): Place => place;
export const keepPlace = (p: Place): void => {
  place = p;
};
/** 年表から、その年のまとめを開く */
export const aimSummary = (year: number): void => {
  place = { year, bank: null, views: [{ kind: "summary" }] };
};
