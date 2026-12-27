// src/domain/dayGoals.ts — 睡眠の長さとスマホの使用時間の、1日の目標（設定 dayGoals）
//
// 2026-12-27 本人「睡眠もスマホも目標を入れよう」「睡眠は7:30、スマホは平日3:00、土日は5:00とかにしよう」。祝日は平日と同じ。
// 使う所：ホームの輪の1周・コンディションのスマホの点・推移と分析の睡眠の線。変えると、前の日の分も新しい目標で描き直される。
// 睡眠の点（sleepScore.ts）の配点と、寝る時刻の目標（sleepGoal）は別。
export type DayGoals = { sleepMin: number; phoneMin: number; phoneOffMin: number };
export type GoalKey = keyof DayGoals;
/** 本人がまだ変えていない間の目標：睡眠7:30・スマホ平日3:00・土日5:00 */
export const DEFAULT_GOALS: DayGoals = { sleepMin: 450, phoneMin: 180, phoneOffMin: 300 };
const PHONE_RANGE = { min: 15, max: 720, step: 15 };
/** 選べる長さ（分）。step ずつ動かす */
export const GOAL_RANGE: Record<GoalKey, { min: number; max: number; step: number }> = {
  sleepMin: { min: 240, max: 720, step: 15 },
  phoneMin: PHONE_RANGE,
  phoneOffMin: PHONE_RANGE,
};
const within = (key: GoalKey, v: number): number => Math.min(GOAL_RANGE[key].max, Math.max(GOAL_RANGE[key].min, Math.round(v)));

export const normalizeDayGoals = (raw: unknown): DayGoals => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const read = (key: GoalKey): number => (typeof r[key] === "number" && Number.isFinite(r[key]) ? within(key, r[key] as number) : DEFAULT_GOALS[key]);
  return { sleepMin: read("sleepMin"), phoneMin: read("phoneMin"), phoneOffMin: read("phoneOffMin") };
};
/** 1つ動かした後の目標。端では止まる */
export const stepGoal = (goals: DayGoals, key: GoalKey, dir: 1 | -1): DayGoals => ({ ...goals, [key]: within(key, goals[key] + dir * GOAL_RANGE[key].step) });

/** その日のスマホの目標（分）。土日だけ別 */
export const phoneGoalOn = (goals: DayGoals, date: string): number => {
  const [y, m, d] = date.split("-").map(Number);
  return [0, 6].includes(new Date(y, m - 1, d).getDay()) ? goals.phoneOffMin : goals.phoneMin;
};

/** 輪に塗る割合。fill＝1周まで、over＝1周を超えた分（スマホだけ。2周目まで）、reached＝睡眠が目標に届いた */
export const goalRing = (what: "sleep" | "phone", min: number | null, goal: number): { fill: number; over: number; reached: boolean } => {
  if (min === null || goal <= 0) return { fill: 0, over: 0, reached: false };
  const share = min / goal;
  return { fill: Math.min(1, share), over: what === "phone" ? Math.min(1, Math.max(0, share - 1)) : 0, reached: what === "sleep" && share >= 1 };
};
