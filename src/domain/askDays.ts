// src/domain/askDays.ts — 日記・体調・睡眠・歩数・部屋・お金・読書を、同じ月・同じ日で横に並べる（AIに渡す表。2026-12-26）
//
// 種類をまたいだ質問（体調と出費、睡眠と歩数、出費の多かった月に何があったか）に答えられるようにするためのもの。
// 平均や件数はここで計算して渡し、AIには計算させない。1年分でも数千字に収まるので、月ごとの表は毎回渡す。
import { inSpan, shiftDay, spanText, type AskRecords, type Span } from "./askRecords";
import { formatClock, formatMinutes, workoutName, type BodyDay } from "./body";
import { CONDITION, conditionsOf } from "./condition";
import { GOOD_FROM } from "./dayRating";
import { yen } from "./money";
import { dailySpend, monthlySpend, type MoneyView } from "./moneyAsk";
import { outOf, type Parts } from "./moneyInsight";
import { phoneBeforeBed, phoneUntil, useText } from "./phone";
import { finishedByDate } from "./readingLog";
import { SLEEP_SCORE, sleepScores } from "./sleepScore";

const MOOD: Record<number, string> = { 1: "悪", 2: "並", 3: "良" };
const WEEK = "日月火水木金土";
const mean = (list: Array<number | null | undefined>): number | null => {
  const v = list.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const hm = (min: number): string => `${Math.floor(Math.round(min) / 60)}時間${Math.round(min) % 60}分`;
const group = <T>(list: T[], key: (x: T) => string): Map<string, T[]> => {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const l = m.get(key(x));
    if (l) l.push(x);
    else m.set(key(x), [x]);
  }
  return m;
};
const moods = (values: number[]): string => ([3, 2, 1] as const).map((r) => `${MOOD[r]}${values.filter((v) => v === r).length}`).join("・");
const weekday = (d: string): number => new Date(`${d}T00:00:00Z`).getUTCDay();

/** 月ごと（最近24か月）と、それより前の年ごと */
export const monthTable = (r: AskRecords, money: MoneyView): string[] => {
  const month = (d: string): string => d.slice(0, 7);
  const diary = group([...new Set(r.entries.map((e) => e.date))], month);
  const rated = group(Object.keys(r.ratings), month);
  const body = group(r.body, (b) => month(b.date));
  const room = group(Object.keys(r.room), month);
  // 途中までしか届いていない日は、平均に入れない
  const phone = group(Object.values(r.phone).filter((p) => p.totalMin !== null && !phoneUntil(p)), (p) => month(p.date));
  const books = group(r.books.flatMap((b) => b.finishes.map((f) => f.date)), month);
  const spend = monthlySpend(money);
  const marked = group(Object.keys(r.dayRatings), month);
  const all = [...new Set([...diary.keys(), ...rated.keys(), ...marked.keys(), ...body.keys(), ...phone.keys(), ...room.keys(), ...books.keys(), ...spend.keys()])].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  if (all.length === 0) return [];
  const from = shiftDay(`${r.today.slice(0, 7)}-01`, -700).slice(0, 7);
  const lines: string[] = [];
  const years = group(all.filter((m) => m < from), (m) => m.slice(0, 4));
  for (const [y, ms] of years) {
    const sum = (g: Map<string, unknown[]>): number => ms.reduce((n, m) => n + (g.get(m)?.length ?? 0), 0);
    lines.push(`- ${y}年${ms.length === 1 ? `（${Number(ms[0].slice(5))}月だけ）` : ms.length < 12 ? `（${Number(ms[0].slice(5))}〜${Number((ms.at(-1) as string).slice(5))}月）` : ""}：${[sum(diary) && `日記${sum(diary)}日`, sum(books) && `読了${sum(books)}`].filter(Boolean).join("、") || "記録は少し"}`);
  }
  for (const m of all.filter((x) => x >= from)) {
    const b = body.get(m) ?? [];
    const [sleep, steps, temp] = [mean(b.map((d) => d.sleepMin)), mean(b.map((d) => d.steps)), mean((room.get(m) ?? []).map((d) => r.room[d].temp))];
    const moves = b.reduce((n, d) => n + d.workouts.length, 0);
    const heart = mean(b.map((d) => d.hrSleepAvg));
    const screen = mean((phone.get(m) ?? []).map((x) => x.totalMin));
    const p = spend.get(m);
    const day = mean((marked.get(m) ?? []).map((d) => r.dayRatings[d]));
    lines.push(
      `- ${m}：${[
        diary.has(m) && `日記${diary.get(m)?.length}日`,
        rated.has(m) && `体調 ${moods((rated.get(m) ?? []).map((d) => r.ratings[d]))}`,
        day !== null && `今日の一日（1〜4） 平均${day.toFixed(1)}（${marked.get(m)?.length}日）`,
        sleep !== null && `睡眠 平均${hm(sleep)}`,
        steps !== null && `歩数 平均${Math.round(steps)}`,
        moves > 0 && `運動${moves}回`,
        screen !== null && `スマホ 平均${useText(screen)}`,
        heart !== null && `寝ている間の心拍 平均${Math.round(heart)}`,
        temp !== null && `部屋 平均${temp.toFixed(1)}℃`,
        books.has(m) && `読了${books.get(m)?.length}`,
        p && `${m === money.latest.slice(0, 7) && m === r.today.slice(0, 7) ? `${Number(money.latest.slice(8))}日までの` : ""}出費${yen(outOf(p))}円（決まって出る${yen(p.fixed)}・ふだん${yen(p.usual)}・特別${yen(p.special)}）・収入${yen(p.in)}円`,
      ].filter(Boolean).join("、")}`,
    );
  }
  return lines;
};

const DAYS_MAX = 100;

export interface DayPick {
  text: string;
  /** 上の、平均をくらべた行だけ（書き出し exportText.ts で使う） */
  compare: string[];
  seen: string;
}

/** 日ごとの表と、アプリで計算したくらべっこ */
export const pickDays = (r: AskRecords, money: MoneyView, periods: Span[]): DayPick => {
  const spend = dailySpend(money);
  const body = new Map<string, BodyDay>(r.body.map((b) => [b.date, b]));
  const read = finishedByDate(r.books);
  const score = sleepScores(r.body, r.sleepGoal);
  const condition = conditionsOf(r.ratings, score, r.phone, r.phoneSkip, r.dayGoals);
  const chars = new Map<string, number>();
  for (const e of r.entries) chars.set(e.date, (chars.get(e.date) ?? 0) + e.text.replace(/\s/g, "").length);
  /** お金の記録がある日にちの範囲。範囲の中で明細の無い日は0円 */
  const paid = (d: string): Parts | null => (money.books.length && d >= `${r.moneyStart}-01-01` && d >= money.first && d <= money.latest ? (spend.get(d) ?? { fixed: 0, usual: 0, special: 0, in: 0 }) : null);
  const middle = new Set(r.dayMiddle);
  const known = (d: string): boolean => Boolean(r.ratings[d] || middle.has(d) || r.dayRatings[d] || body.has(d) || r.phone[d] || r.room[d] || spend.has(d) || read[d] || r.inputs[d]);

  const spans = periods.length ? periods.slice(0, 4) : [{ from: shiftDay(r.today, -365), to: r.today }];
  const dates = new Set<string>();
  for (const d of [...middle, ...Object.keys(r.ratings), ...Object.keys(r.dayRatings), ...body.keys(), ...Object.keys(r.phone), ...Object.keys(r.room), ...spend.keys(), ...Object.keys(read), ...Object.keys(r.inputs)]) if (spans.some((s) => inSpan(d, s))) dates.add(d);
  const all = [...dates].filter(known).sort();
  const name = periods.length ? spans.map(spanText).join("・") : "この1年";
  if (all.length === 0) return { text: `◆ ${name}の、体調・睡眠・歩数・スマホ・部屋・出費の日ごとの記録は無い`, compare: [], seen: "" };

  const out: string[] = [];
  const row = (title: string, list: string[]): string => {
    const b = list.map((d) => body.get(d));
    const next = list.map((d) => body.get(shiftDay(d, 1))?.sleepMin);
    const m = list.map(paid).filter((x): x is Parts => x !== null);
    const screen = mean(list.map((d) => (r.phone[d] && !phoneUntil(r.phone[d]) ? r.phone[d].totalMin : null)));
    const [sleep, point, steps, usual, after] = [mean(b.map((x) => x?.sleepMin)), mean(list.map((d) => score[d]?.total)), mean(b.map((x) => x?.steps)), mean(m.map((x) => x.usual)), mean(next)];
    const [day, cond] = [mean(list.map((d) => r.dayRatings[d])), mean(list.map((d) => condition[d]?.total))];
    const rate = list.map((d) => r.ratings[d]).filter(Boolean);
    return `- ${title}（${list.length}日）：${[
      sleep !== null && `前の晩の睡眠 ${hm(sleep)}`,
      point !== null && `睡眠の点 ${Math.round(point)}`,
      after !== null && `その夜の睡眠 ${hm(after)}`,
      steps !== null && `歩数 ${Math.round(steps)}`,
      screen !== null && `スマホ ${useText(screen)}`,
      usual !== null && `ふだんの出費 1日${yen(usual)}円`,
      cond !== null && `コンディション ${Math.round(cond)}`,
      day !== null && `今日の一日（1〜4） ${day.toFixed(1)}`,
      rate.length > 0 && `体調 ${moods(rate)}`,
    ].filter(Boolean).join("、")}`;
  };
  const slept = all.filter((d) => typeof body.get(d)?.sleepMin === "number");
  out.push(`◆ ${name}の平均をくらべたもの（アプリで計算。日数が少ないものは、たまたまのことがある）`);
  for (const v of [3, 2, 1]) {
    const l = all.filter((d) => r.ratings[d] === v);
    if (l.length) out.push(row(`体調が「${MOOD[v]}」の日`, l));
  }
  const [good, plain] = [all.filter((d) => r.dayRatings[d] >= GOOD_FROM), all.filter((d) => r.dayRatings[d] && r.dayRatings[d] < GOOD_FROM)];
  if (good.length && plain.length) out.push(row("今日の一日が3・4の日", good), row("今日の一日が1・2の日", plain));
  const [long, short] = [slept.filter((d) => (body.get(d)?.sleepMin ?? 0) >= r.dayGoals.sleepMin), slept.filter((d) => (body.get(d)?.sleepMin ?? 0) < r.dayGoals.sleepMin)];
  if (long.length && short.length) out.push(row(`睡眠${formatMinutes(r.dayGoals.sleepMin)}以上の日`, long), row(`睡眠${formatMinutes(r.dayGoals.sleepMin)}より短い日`, short));
  const [off, on] = [all.filter((d) => [0, 6].includes(weekday(d))), all.filter((d) => ![0, 6].includes(weekday(d)))];
  if (off.length && on.length) out.push(row("土日", off), row("平日", on));

  const compare = out.slice(1);
  const shown = all.slice(-DAYS_MAX);
  out.push(`◆ 日ごと${shown.length < all.length ? `（新しいほうの${shown.length}日だけ。上の平均は${all.length}日分）` : ""}。睡眠は起きた日に入る。出費はカードが記録された日で、使った日とずれることがある${shown.some((d) => score[d]?.total != null) ? `。睡眠の点は100点満点（${Object.values(SLEEP_SCORE).map((x) => `${x.label}${x.max}`).join("・")}。寝る時刻は目標${r.sleepGoal.bed}とくらべ、早いぶんには減らない。測れていない項目がある日は、残りの項目の割合）` : ""}${shown.some((d) => r.dayRatings[d]) ? "。「一日」は、その日を本人が1〜4で付けたもの（4が最高、まん中は無い）" : ""}${shown.some((d) => condition[d]?.total != null) ? `。コンディションは100点満点の計算（${Object.values(CONDITION).map((x) => `${x.label}${x.max}`).join("・")}。体調を付けた日だけ。スマホは「むだ」に分けたアプリ（動画・SNS・ブラウザなど）の時間だけを数え、本人が決めた1日の目標（平日${formatMinutes(r.dayGoals.phoneMin)}・土日${formatMinutes(r.dayGoals.phoneOffMin)}）までが満点（睡眠の長さの目標は${formatMinutes(r.dayGoals.sleepMin)}）${r.phoneSkip.apps.length ? `、数えないアプリ：${r.phoneSkip.apps.join("・")}` : ""}${r.phoneSkip.waste.length ? `、むだに分けたアプリ：${r.phoneSkip.waste.join("・")}` : ""}）。一日の良し悪しの点ではない` : ""}`);
  for (const d of shown) {
    const b = body.get(d);
    const p = spend.get(d);
    const moves = b?.workouts ?? [];
    const ph = r.phone[d];
    const inBed = phoneBeforeBed(b, ph);
    out.push(
      `${d}(${WEEK[weekday(d)]}) ${[
        r.dayRatings[d] && `一日${r.dayRatings[d]}/4`,
        middle.has(d) && "一日3/5（前の5段階のまま）",
        condition[d]?.total != null && `コンディション${condition[d].total}${condition[d].open ? "（途中）" : ""}`,
        r.ratings[d] && `体調${MOOD[r.ratings[d]]}`,
        typeof b?.sleepMin === "number" && `睡眠${hm(b.sleepMin)}${b.sleepStartMs ? `（${formatClock(b.sleepStartMs)}〜${formatClock(b.sleepEndMs)}）` : ""}${b.deepMin ? `・深い${b.deepMin}分` : ""}`,
        score[d]?.total != null && `睡眠の点${score[d].total}（${score[d].items.filter((i) => i.got !== null).map((i) => `${i.label}${i.got}`).join("・")}）`,
        typeof b?.steps === "number" && `歩数${b.steps}`,
        b?.hrSleepAvg && `寝ている間の心拍${Math.round(b.hrSleepAvg)}`,
        b?.spo2Avg && `血中酸素${Math.round(b.spo2Avg)}%`,
        b?.kcalActive && `活動${Math.round(b.kcalActive)}kcal`,
        moves.length > 0 && moves.map((w) => `${workoutName(w.type)}${Math.round((w.endMs - w.startMs) / 60000)}分`).join("・"),
        ph?.totalMin != null && `スマホ${useText(ph.totalMin)}${[phoneUntil(ph), ...ph.apps.slice(0, 5).map((a) => `${a.name}${useText(a.min)}`)].filter(Boolean).join("・").replace(/^(.+)$/, "（$1）")}`,
        inBed !== null && `前の晩、寝る前1時間のスマホ${useText(inBed)}`,
        r.room[d] && `部屋${r.room[d].temp.toFixed(1)}℃・湿度${Math.round(r.room[d].hum)}%`,
        p && (p.usual > 0 || p.special > 0) && `出費 ふだん${yen(p.usual)}円${p.special ? `・特別${yen(p.special)}円` : ""}`,
        read[d] && `読了${read[d]}`,
        r.inputs[d] && `インプット:${r.inputs[d].slice(0, 60)}`,
        chars.has(d) && `日記${chars.get(d)}字`,
      ].filter(Boolean).join("、")}`,
    );
  }
  return { text: out.join("\n"), compare, seen: `${name}の${all.some((d) => r.dayRatings[d]) ? "今日の一日・" : ""}体調・睡眠・歩数・スマホ・日ごとの出費（${all.length}日分）` };
};
