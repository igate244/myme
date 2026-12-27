// src/domain/dayGoals.ts — 睡眠の長さとスマホの使用時間の、1日の目標（設定 dayGoals。2026-12-27 本人「睡眠もスマホも目標を入れよう」）
//
// ホームの輪の1周と、コンディションのスマホの点がこれを使う。変えると、前の日の輪と点も新しい目標で描き直される。
// 寝る時刻の目標（sleepScore.ts の sleepGoal）と、睡眠の点の「時間」の配点は、これとは別のまま。
export type DayGoals = { sleepMin: number; phoneMin: number };
export type GoalKey = keyof DayGoals;
export const DEFAULT_GOALS: DayGoals = { sleepMin: 420, phoneMin: 150 };
/** 選べる長さ（分）。step ずつ動かす */
export const GOAL_RANGE: Record<GoalKey, { min: number; max: number; step: number }> = {
  sleepMin: { min: 240, max: 720, step: 15 },
  phoneMin: { min: 15, max: 720, step: 15 },
};
const within = (key: GoalKey, v: number): number => Math.min(GOAL_RANGE[key].max, Math.max(GOAL_RANGE[key].min, Math.round(v)));

export const normalizeDayGoals = (raw: unknown): DayGoals => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const read = (key: GoalKey): number => (typeof r[key] === "number" && Number.isFinite(r[key]) ? within(key, r[key] as number) : DEFAULT_GOALS[key]);
  return { sleepMin: read("sleepMin"), phoneMin: read("phoneMin") };
};
/** 1つ動かした後の目標。端では止まる */
export const stepGoal = (goals: DayGoals, key: GoalKey, dir: 1 | -1): DayGoals => ({ ...goals, [key]: within(key, goals[key] + dir * GOAL_RANGE[key].step) });

/** 輪に塗る割合。fill＝1周まで、over＝1周を超えた分（スマホだけ。2周目まで） */
export const goalRing = (key: GoalKey, min: number | null, goal: number): { fill: number; over: number; reached: boolean } => {
  if (min === null || goal <= 0) return { fill: 0, over: 0, reached: false };
  const share = min / goal;
  return { fill: Math.min(1, share), over: key === "phoneMin" ? Math.min(1, Math.max(0, share - 1)) : 0, reached: key === "sleepMin" && share >= 1 };
};
