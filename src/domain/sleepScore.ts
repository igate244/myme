// src/domain/sleepScore.ts — 睡眠の点（100点満点。2026-12-27 本人と決めた配点）
//
// バンドの記録（BodyDay）から、見るたびに計算する。点はどこにも保存しない＝配点を直せば、前の日の点も全部いっしょに変わる。
// 寝る時刻は、本人の目標（設定 sleepGoal。はじめは22:00）とくらべる。早く寝た日は減らさない（v2.87。前はいつもの平均とのずれで、早く寝た日も減っていた）。減り方は v2.88 でゆるめた（本人「結構厳しい」）。
// 深い睡眠は点に入れない（バンドの段階分けは当てになりにくいので、表示だけ）。
// 睡眠の長さの目標（dayGoals.ts。輪・推移の線・連続日数が使う）とは別物。目標を変えても、時間の配点（7:30で満点）は変わらない。
import { formatBedtime, formatMinutes, shiftDate, type BodyDay, type SleepSegment } from "./body";

export type SleepItemKey = "time" | "bed" | "wake" | "heart";

/**
 * 配点はここだけ。調子と比べて直すときは、この表の数字を変える。
 * points は [測った値, 点] を小さい順に。間は比例、はしより外ははしの点のまま。
 */
export const SLEEP_SCORE = {
  /** 眠った時間（分） */
  time: { label: "時間", max: 40, points: [[180, 0], [240, 8], [300, 18], [360, 29], [420, 37], [450, 40]] },
  /** 寝る時刻が、目標より何分おそいか（早いときは満点） */
  bed: { label: "寝る時刻", max: 25, points: [[30, 25], [180, 0]] },
  /** 途中で起きていた合計（分） */
  wake: { label: "途中で起きた", max: 20, points: [[20, 20], [90, 0]] },
  /** 睡眠中の平均の心拍が、いつも（前の28日の平均）より何回高いか */
  heart: { label: "心拍", max: 15, points: [[3, 15], [12, 0]], backDays: 28, need: 7 },
} as const;

/** 記録が欠けた日は、残りの項目の割合で出す（取れた点÷残りの満点）。残りの満点がこれより小さい日は点を出さない */
export const SLEEP_SCORE_MIN_COVER = 60;
/** 「いつも」を出すのに何日前まで要るか（読む側は、見せる日数よりこれだけ余分に読む） */
export const SLEEP_SCORE_BACK_DAYS = SLEEP_SCORE.heart.backDays;

/** 寝る時刻の目標（設定 sleepGoal）。bed は「22:00」。変えると、前の日の点も新しい目標で計算し直される */
export type SleepGoal = { bed: string };
export const DEFAULT_SLEEP_GOAL: SleepGoal = { bed: "22:00" };
export const isClock = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const normalizeSleepGoal = (raw: unknown): SleepGoal => {
  const bed = (raw as { bed?: unknown } | null | undefined)?.bed;
  return isClock(bed) ? { bed } : DEFAULT_SLEEP_GOAL;
};
/** 時刻 → 正午からの分（22:00=600、0:30=750）。夜中の0時をまたいでも、そのまま引き算できる（body.ts の bedtimesOf と同じ） */
const fromNoon = (h: number, m: number): number => (h * 60 + m + 720) % 1440;
/** 「22:00」→ 正午からの分 */
export const clockFromNoon = (clock: string): number => {
  const [h, m] = clock.split(":").map(Number);
  return fromNoon(h, m);
};

export type SleepScoreItem = {
  key: SleepItemKey;
  label: string;
  max: number;
  /** 記録が無い・いつもの値がまだ出せないときは null */
  got: number | null;
  /** その晩の値（「7:02」「23:40」「42分」「58」）。無ければ「—」 */
  value: string;
  /** いつもとの差など、ひとこと。寝る時刻は、目標とくらべた続きの言葉（「より20分早い」） */
  note: string;
};
export type SleepScore = {
  /** 0〜100。出せない日は null */
  total: number | null;
  items: SleepScoreItem[];
  /** 点を付けられた項目で取れた点の合計と、その満点の合計（全部そろえば100） */
  got: number;
  cover: number;
};

/** 折れ線の表から点を読む */
export const pointsAt = (table: readonly (readonly [number, number])[], x: number): number => {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return table[table.length - 1][1];
};

const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const MIN = 60000;
const minutes = (s: SleepSegment): number => Math.floor((s.endMs - s.startMs) / MIN);

/** 記録の切れ目がこれより短ければ、続けて眠っていたとみなす（分） */
const JOIN_GAP = 5;
/** 切れ目がこれより長ければ、別の眠り（昼寝など）とみなす（分） */
const NIGHT_GAP = 120;
/** 切れ目のあとにこれだけ眠っていれば「途中で起きた」。短い二度寝は、起きたあとのこととして数えない（分） */
const RESUME_MIN = 90;

/**
 * その晩（いちばん長い眠りのまとまり）の、途中で起きた合計と心拍。
 * バンドは、しばらく起きていると眠りを2つに分けて記録し、その間は awakeMin に入らない。その間も「途中で起きた」に足す。
 * 同じ日に昼寝があると、中継アプリの心拍の平均は昼の分まで混ざるので、夜の分だけで出し直す。
 */
export const nightOf = (d: BodyDay): { awakeMin: number | null; outMin: number; heart: number | null } => {
  const whole = { awakeMin: d.awakeMin, outMin: 0, heart: d.hrSleepAvg };
  const blocks: SleepSegment[][] = [];
  for (const s of d.sleepStages) {
    const last = blocks[blocks.length - 1]?.at(-1);
    if (last && s.startMs - last.endMs < JOIN_GAP * MIN) blocks[blocks.length - 1].push(s);
    else blocks.push([s]);
  }
  if (blocks.length < 2 || d.awakeMin === null) return whole;
  const slept = (list: SleepSegment[][]): number => list.flat().filter((s) => s.stage !== 0).reduce((a, s) => a + minutes(s), 0);
  const gapAfter = (i: number): number => Math.floor((blocks[i + 1][0].startMs - (blocks[i].at(-1) as SleepSegment).endMs) / MIN);
  let from = 0;
  for (let i = 1; i < blocks.length; i++) if (slept([blocks[i]]) > slept([blocks[from]])) from = i;
  let to = from;
  while (from > 0 && gapAfter(from - 1) <= NIGHT_GAP) from--;
  // 後ろは、切れ目が短くて、そこからあとをしっかり眠っているところまで
  let end = to;
  while (end < blocks.length - 1 && gapAfter(end) <= NIGHT_GAP) end++;
  for (let i = end; i > to; i--) if (slept(blocks.slice(i, end + 1)) >= RESUME_MIN) to = i;
  let outMin = 0;
  for (let i = from; i < to; i++) outMin += gapAfter(i);
  if (from === 0 && to === blocks.length - 1) return { ...whole, awakeMin: d.awakeMin + outMin, outMin };
  const night = blocks.slice(from, to + 1).flat();
  const hr = d.hrSeries.filter((p) => p.ms >= night[0].startMs - 10 * MIN && p.ms < (night.at(-1) as SleepSegment).endMs).map((p) => p.value);
  return {
    awakeMin: night.filter((s) => s.stage === 0).reduce((a, s) => a + minutes(s), 0) + outMin,
    outMin,
    heart: hr.length >= 3 ? mean(hr) : d.hrSleepAvg,
  };
};

/** 朝6時〜夕方6時に始まった3時間より短い眠りだけの日は、昼寝だけ（夜はバンドを付けていない）とみなして点を出さない */
const napOnly = (d: BodyDay): boolean => {
  if (d.sleepStartMs === null || (d.sleepMin ?? 0) >= 180) return false;
  const h = new Date(d.sleepStartMs).getHours();
  return h >= 6 && h < 18;
};

const spanText = (min: number): string => (min < 60 ? `${min}分` : min % 60 === 0 ? `${min / 60}時間` : `${Math.floor(min / 60)}時間${min % 60}分`);

/** 全部の日の点。睡眠の記録が無い日・昼寝だけの日は入らない。days の順番は問わない */
export const sleepScores = (days: BodyDay[], goal: SleepGoal = DEFAULT_SLEEP_GOAL): Record<string, SleepScore> => {
  const slept = days.filter((d) => d.sleepMin !== null && d.sleepMin > 0 && !napOnly(d));
  const nights = new Map(slept.map((d) => [d.date, nightOf(d)]));
  const goalMin = clockFromNoon(goal.bed);
  /** 前の n 日の値（その日は入れない） */
  const before = (date: string, n: number, valueOf: (d: string) => number | null | undefined): number[] => {
    const out: number[] = [];
    for (let i = 1; i <= n; i++) {
      const v = valueOf(shiftDate(date, -i));
      if (v !== null && v !== undefined) out.push(v);
    }
    return out;
  };
  const out: Record<string, SleepScore> = {};
  for (const d of slept) {
    const S = SLEEP_SCORE;
    const item = (key: SleepItemKey, x: number | null, value: string, note: string): SleepScoreItem => ({
      key,
      label: S[key].label,
      max: S[key].max,
      got: x === null ? null : Math.round(pointsAt(S[key].points, x)),
      value,
      note,
    });
    const night = nights.get(d.date) as ReturnType<typeof nightOf>;
    const sleepMin = d.sleepMin as number;
    const full = S.time.points[S.time.points.length - 1][0];

    let bed = item("bed", null, "—", "寝た時刻の記録なし");
    if (d.sleepStartMs !== null) {
      const at = new Date(d.sleepStartMs);
      const bedAt = fromNoon(at.getHours(), at.getMinutes());
      const late = bedAt - goalMin;
      bed = item("bed", late, formatBedtime(bedAt), late === 0 ? "ちょうど" : `より${spanText(Math.abs(late))}${late > 0 ? "遅い" : "早い"}`);
    }

    let heart = item("heart", null, "—", "心拍の記録なし");
    if (night.heart !== null) {
      const list = before(d.date, S.heart.backDays, (x) => nights.get(x)?.heart);
      const usual = mean(list);
      const value = String(Math.round(night.heart));
      if (usual === null || list.length < S.heart.need) heart = item("heart", null, value, `いつもの心拍は、あと${S.heart.need - list.length}晩で出せる`);
      else {
        const diff = night.heart - usual;
        const n = Math.round(Math.abs(diff));
        heart = item("heart", diff, value, `いつも ${Math.round(usual)}${n === 0 ? " とほぼ同じ" : ` より約${n}${diff > 0 ? "高い" : "低い"}`}`);
      }
    }

    const items = [
      item("time", sleepMin, formatMinutes(sleepMin), sleepMin >= full ? "" : `${formatMinutes(full)} で満点`),
      bed,
      night.awakeMin === null
        ? item("wake", null, "—", "途中で起きた記録なし")
        : item("wake", night.awakeMin, `${night.awakeMin}分`, night.outMin > 0 ? `うち${night.outMin}分は、記録が切れていた間` : ""),
      heart,
    ];
    const scored = items.filter((i) => i.got !== null);
    const cover = scored.reduce((a, i) => a + i.max, 0);
    const got = scored.reduce((a, i) => a + (i.got as number), 0);
    out[d.date] = { total: cover < SLEEP_SCORE_MIN_COVER ? null : Math.round((got / cover) * 100), items, got, cover };
  }
  return out;
};

/** 欠けた項目があるときの説明（全部そろっていれば null）。sum は「50 / 85 の割合で 59点」の元の数字 */
export const coverNote = (s: SleepScore): { text: string; sum: string } | null => {
  const missing = s.items.filter((i) => i.got === null);
  if (missing.length === 0) return null;
  const why = `${missing.map((i) => i.label).join("と")}は${missing.every((i) => i.value === "—") ? "測れていない" : "まだ点を付けられない"}ので、`;
  return s.total === null
    ? { text: `${why}合計の点は出していない`, sum: "" }
    : { text: `${why}残り${s.items.length - missing.length}つの割合で計算した`, sum: `${s.got} / ${s.cover} → ${s.total}点` };
};
