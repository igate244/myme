// src/domain/scoreRing.ts — 睡眠の点の内訳の輪：どこからどこまでを塗るか（角度は上から右まわり、0〜360）
import type { SleepItemKey, SleepScoreItem } from "./sleepScore";

export type RingPart = {
  key: SleepItemKey;
  /** 区切りの始めと終わり。長さが配点になる */
  from: number;
  to: number;
  /** ここまでが取れた点。測れていない項目は null（減った分とは別の見せ方にする） */
  filled: number | null;
};

/** 区切りどうしのすき間（度） */
const GAP = 4;

export const ringParts = (items: Pick<SleepScoreItem, "key" | "max" | "got">[]): RingPart[] => {
  const total = items.reduce((a, i) => a + i.max, 0);
  let at = 0;
  return items.map((i) => {
    const from = at + GAP / 2;
    at += (i.max / total) * 360;
    const to = at - GAP / 2;
    return { key: i.key, from, to, filled: i.got === null ? null : from + ((to - from) * i.got) / i.max };
  });
};
