// src/hooks/sideScroll.ts — 横に払う動きと、横にすべらせる列が取り合わないように
/**
 * 横にすべらせる列の中から始まった指の動きか（はみ出しているときだけ）。日をめくるスワイプと取り合わないように、日記の画面が見る
 */
export const inSideScroll = (target: EventTarget | null): boolean => {
  const row = (target as HTMLElement | null)?.closest?.("[data-side-scroll]");
  return Boolean(row && row.scrollWidth > row.clientWidth + 1);
};
