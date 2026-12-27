// src/domain/year.ts — からだの「年」：1年分を、1週間ずつの平均にする（1日ずつだと、細かく揺れて流れが見えない）
import { shiftDate } from "./body";

export const YEAR_WEEKS = 52;
/** 記録がこれより少ない週は、平均を出さない（1〜2日だけの週で、線がはねるため） */
export const WEEK_NEED = 3;

/** end の日で終わる7日ずつを、古い順に52週。1つが7日分の日付（古い順） */
export const weeksUpTo = (end: string): string[][] => Array.from({ length: YEAR_WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => shiftDate(end, (w - YEAR_WEEKS + 1) * 7 + d - 6)));

/** 週ごとの平均。記録の無い日は入れない */
export const weekMeans = (weeks: string[][], valueOf: (date: string) => number | null | undefined): Array<number | null> =>
  weeks.map((dates) => {
    const got = dates.map(valueOf).filter((v): v is number => v != null);
    return got.length < WEEK_NEED ? null : got.reduce((a, b) => a + b, 0) / got.length;
  });

/** 横の目もり：その月の1日が入っている週の番号と、月 */
export const monthMarks = (weeks: string[][]): { at: number; month: number }[] =>
  weeks.flatMap((dates, at) => {
    const first = dates.find((d) => d.endsWith("-01"));
    return first ? [{ at, month: Number(first.slice(5, 7)) }] : [];
  });
