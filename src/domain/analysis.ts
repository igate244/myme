// src/domain/analysis.ts — からだの分析のいちばん上：体調の差・この7日（2026-12-27。「今夜の一手」は v3.9 で外した）
//
// 記録から言えることだけを出す。効く・効かないは言い切らない。日数が足りないうちは、足りないと出す。
import { bedtimesOf, shiftDate, type BodyDay } from "./body";
import { phoneAverage, phoneBeforeBed, type PhoneMap } from "./phone";

/** この日数に満たないグループは、平均もくらべることもしない */
export const FEW = 3;
/** これより小さい睡眠の差は、差と言わない（分） */
const GAP = 15;

const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const enough = (xs: number[]): number | null => (xs.length < FEW ? null : mean(xs));
const kept = (xs: Array<number | null | undefined>): number[] => xs.filter((v): v is number => v != null);

export type MoodGroup = { rating: 1 | 2 | 3; n: number; sleeps: number[]; sleep: number | null; bed: number | null; bedPhone: number | null };
/** 体調ごとの、その日の朝までの睡眠・寝た時刻・寝る前のスマホ。良・並・悪の順 */
export const moodGroups = (days: BodyDay[], ratingOf: (date: string) => number | null, phone: PhoneMap): MoodGroup[] => {
  const beds = new Map(bedtimesOf(days).map((b) => [b.date, b.min]));
  return ([3, 2, 1] as const).map((rating) => {
    const mine = days.filter((d) => ratingOf(d.date) === rating);
    const sleeps = kept(mine.map((d) => d.sleepMin));
    return {
      rating,
      n: mine.length,
      sleeps,
      sleep: enough(sleeps),
      bed: enough(kept(mine.map((d) => beds.get(d.date)))),
      bedPhone: enough(kept(mine.map((d) => phoneBeforeBed(d, phone[d.date])))),
    };
  });
};

/** くらべられるグループのうち、いちばん体調の良い方と悪い方の、睡眠の差（分）。くらべられないときは null */
export const moodSleepGap = (groups: MoodGroup[]): { good: MoodGroup; bad: MoodGroup; diff: number; clear: boolean } | null => {
  const ok = groups.filter((g) => g.sleep !== null);
  if (ok.length < 2) return null;
  const [good, bad] = [ok[0], ok[ok.length - 1]];
  const diff = (good.sleep ?? 0) - (bad.sleep ?? 0);
  return { good, bad, diff, clear: Math.abs(diff) >= GAP };
};

export type WeekPhone = { now: { days: number; min: number } | null; delta: number | null };
/** 今日までの7日の使用時間の平均と、前の7日との差。1日分そろった日だけで計算し、差はどちらも3日分以上あるときだけ */
export const weekPhone = (phone: PhoneMap, today: string): WeekPhone => {
  const avg = (to: string) => phoneAverage(Array.from({ length: 7 }, (_, i) => phone[shiftDate(to, -i)]));
  const now = avg(today);
  const before = avg(shiftDate(today, -7));
  return { now, delta: now && before && now.days >= FEW && before.days >= FEW ? Math.round(now.min) - Math.round(before.min) : null };
};
