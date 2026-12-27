// src/domain/tonight.ts — からだの分析のいちばん上：今夜の一手・調子の差・この7日（2026-12-27）
//
// 記録から言えることだけを出す。効く・効かないは言い切らない。日数が足りないうちは、足りないと出す。
import type { DaySide } from "./dayRating";
import { bedtimesOf, medianOf, shiftDate, type BodyDay } from "./body";
import { phoneAverage, phoneBeforeBed, type PhoneMap } from "./phone";
import { SLEEP_SCORE, clockFromNoon, type SleepGoal } from "./sleepScore";

/** この日数に満たないグループは、平均もくらべることもしない */
export const FEW = 3;
/** これより小さい睡眠の差は、差と言わない（分） */
const GAP = 15;

const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const enough = (xs: number[]): number | null => (xs.length < FEW ? null : mean(xs));
const kept = (xs: Array<number | null | undefined>): number[] => xs.filter((v): v is number => v != null);
const between = (days: BodyDay[], from: string, to: string): BodyDay[] => days.filter((d) => d.date >= from && d.date <= to);

/** 「22:30までに」の時刻（正午からの分）。睡眠の点で満点になる、目標より30分おそい所まで */
export const bedLimit = (goal: SleepGoal): number => clockFromNoon(goal.bed) + SLEEP_SCORE.bed.points[0][0];

export type NightMark = { date: string; min: number | null; ok: boolean };
/** to の朝までの7晩。date は起きた日 */
export const sevenNights = (days: BodyDay[], limit: number, to: string): NightMark[] => {
  const byDate = new Map(bedtimesOf(days).map((b) => [b.date, b.min]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(to, i - 6);
    const min = byDate.get(date) ?? null;
    return { date, min, ok: min !== null && min <= limit };
  });
};

export type Tonight =
  /** 寝る時刻をはやめる。sleepMin は、いつもの時刻に起きたら眠れそうな分 */
  | { kind: "bed"; limit: number; avg: number; wake: number | null; sleepMin: number | null }
  /** 寝る前1時間のスマホを under 分までに。少ない晩のほうが gain 分長く寝ている */
  | { kind: "phone"; under: number; gain: number }
  | { kind: "keep"; limit: number; ok: number; n: number }
  | { kind: "wait"; left: number };

/** 寝る前1時間のスマホが少ない晩と多い晩（まん中の値で分ける）で、睡眠がどれだけちがうか */
export const bedPhoneGap = (days: BodyDay[], phone: PhoneMap): { split: number; less: number; more: number } | null => {
  const nights = days.flatMap((d) => {
    const use = phoneBeforeBed(d, phone[d.date]);
    return use === null || d.sleepMin === null ? [] : [{ use, sleep: d.sleepMin }];
  });
  const split = medianOf(nights.map((n) => n.use));
  if (split === null) return null;
  const less = enough(nights.filter((n) => n.use < split).map((n) => n.sleep));
  const more = enough(nights.filter((n) => n.use >= split).map((n) => n.sleep));
  return less === null || more === null ? null : { split, less, more };
};

/** 今夜することを1つだけ。まず寝る時刻、それが足りていれば寝る前のスマホ（少ない晩に長く寝ているときだけ） */
export const tonightOf = (days: BodyDay[], phone: PhoneMap, limit: number, today: string): Tonight => {
  const week = sevenNights(days, limit, today);
  const mins = kept(week.map((n) => n.min));
  const avg = enough(mins);
  if (avg === null) return { kind: "wait", left: FEW - mins.length };
  const recent = between(days, shiftDate(today, -13), today);
  if (avg > limit) {
    const wakes = recent.flatMap((d) => {
      const t = d.sleepEndMs === null ? null : new Date(d.sleepEndMs);
      return t && t.getHours() >= 3 && t.getHours() < 12 ? [t.getHours() * 60 + t.getMinutes() + 720] : [];
    });
    const lying = recent.flatMap((d) => (d.sleepStartMs === null || d.sleepEndMs === null || d.sleepMin === null ? [] : [(d.sleepEndMs - d.sleepStartMs) / 60_000 - d.sleepMin]));
    const wake = wakes.length < FEW ? null : medianOf(wakes);
    return { kind: "bed", limit, avg, wake, sleepMin: wake === null ? null : wake - limit - Math.max(0, medianOf(lying) ?? 0) };
  }
  const gap = bedPhoneGap(between(days, shiftDate(today, -29), today), phone);
  if (gap && gap.less - gap.more >= GAP) return { kind: "phone", under: Math.max(5, Math.round(gap.split / 5) * 5), gain: gap.less - gap.more };
  return { kind: "keep", limit, ok: week.filter((n) => n.ok).length, n: mins.length };
};

export type MoodGroup = { side: DaySide; n: number; sleeps: number[]; sleep: number | null; bed: number | null; bedPhone: number | null };
/** 3・4の日と1・2の日の、その日の朝までの睡眠・寝た時刻・寝る前のスマホ。3・4の日が先 */
export const moodGroups = (days: BodyDay[], sideOf: (date: string) => DaySide | null, phone: PhoneMap): MoodGroup[] => {
  const beds = new Map(bedtimesOf(days).map((b) => [b.date, b.min]));
  return ([2, 1] as const).map((side) => {
    const mine = days.filter((d) => sideOf(d.date) === side);
    const sleeps = kept(mine.map((d) => d.sleepMin));
    return {
      side,
      n: mine.length,
      sleeps,
      sleep: enough(sleeps),
      bed: enough(kept(mine.map((d) => beds.get(d.date)))),
      bedPhone: enough(kept(mine.map((d) => phoneBeforeBed(d, phone[d.date])))),
    };
  });
};

/** くらべられるグループのうち、3・4の日と1・2の日の、睡眠の差（分）。くらべられないときは null */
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
