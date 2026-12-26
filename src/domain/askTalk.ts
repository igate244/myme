// src/domain/askTalk.ts — AIに続けて聞くときの、前のやりとりの渡し方（2026-12-26 本人「AIは追加質問とかできないの？」）
//
//   * 渡すのは最後の TURNS 回まで。いちばん新しい答えは長め、古い答えは短く切る（長く続けても1回の費用がふくらまない）
//   * 前に読んだ記録は控えておき（Used）、話が続いていれば、もう一度渡す。中身は毎回アプリの記録から読み直す
//   * 手紙を渡して答えたやりとりは、手紙の話が続いている間だけ渡す。別の話題になったら、質問も答えも渡さない
import { clip, isDay, spanText, type Span } from "./askRecords";
import type { AskDoc } from "./askDocs";
import type { DiaryEvent, MoneyAsk } from "./moneyAsk";
import type { AskPick, SelfAnswer } from "./selfAsk";

/** 前に読んだ記録。目次の番号は記録が増えると変わるので、種類・日付・題名で控える */
export interface Used {
  dates: string[];
  docs: string[];
  periods: Span[];
  events: DiaryEvent[];
  days?: true;
  money?: MoneyAsk;
}

export type Turn = { q: string } & Pick<SelfAnswer, "answer" | "about" | "used" | "letters" | "asking" | "doubt">;

const TURNS = 4;
const Q_MAX = 240;
const LAST_ANSWER = 1400;
const OLD_ANSWER = 450;

/** 前のやりとりの文。letters が false なら、手紙の中身が入ったやりとりは出さない */
export const talkText = (turns: Turn[], o: { letters: boolean }): string => {
  const recent = turns.slice(-TURNS);
  return recent
    .map((t, i) => {
      if (t.letters && !o.letters) return "（ここで、未来への手紙の話をした。中身はここには出さない）";
      const about = t.about && t.about !== t.q ? `（＝${clip(t.about, Q_MAX)}）` : "";
      return `本人：${clip(t.q, Q_MAX)}${about}\n${t.asking ? "AIの聞き返し" : "AI"}：${clip(t.answer, i === recent.length - 1 ? LAST_ANSWER : OLD_ANSWER)}`;
    })
    .join("\n");
};

const LETTER = "未来への手紙";
export const docKey = (d: AskDoc): string => `${d.kind}|${d.date}|${d.title}`;
const docsBy = (used: Used, docs: AskDoc[]): AskDoc[] => {
  const want = new Set(used.docs);
  return docs.filter((d) => want.has(docKey(d)));
};

/** 軽いモデルに見せる「前に読んだ記録」 */
export const usedText = (used: Used | undefined, docs: AskDoc[]): string => {
  if (!used) return "";
  const rows = [
    used.dates.length && `日記 ${used.dates.join("・")}`,
    docsBy(used, docs.filter((d) => d.kind !== LETTER)).map((d) => d.id).join("・"),
    used.periods.length && `期間 ${used.periods.map(spanText).join("・")}`,
    used.events.length && `出来事 ${used.events.map((e) => `${clip(e.title, 30)}（${spanText(e)}）`).join("・")}`,
    used.money && `お金 ${JSON.stringify(used.money)}`,
    used.days && "日ごとの表",
  ].filter(Boolean);
  return rows.length ? `前の質問で読んだ記録：${rows.join("／")}\n` : "";
};

const join = (a: string[], b: string[], max: number): string[] => [...new Set([...a, ...b])].slice(0, max);

/** 前に読んだ記録を、今回選んだものの後ろに足す。期間・出来事・お金の条件は、今回のほうがあればそちら */
export const carryPick = (pick: AskPick, used: Used, docs: AskDoc[]): AskPick => {
  const same = pick.periods.length === 0 && pick.events.length === 0;
  return {
    ...pick,
    dates: join(pick.dates, used.dates, 40),
    ids: join(pick.ids, docsBy(used, docs).map((d) => d.id), 50),
    periods: same ? used.periods : pick.periods,
    events: same ? used.events : pick.events,
    days: pick.days || used.days === true,
    money: pick.money ?? used.money ?? null,
  };
};

const strings = (v: unknown, max: number): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "").slice(0, max) : []);
const objects = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : []);

export const normalizeUsed = (raw: unknown): Used | null => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const span = (x: Record<string, unknown>): Span[] => (isDay(x.from) && isDay(x.to) && x.from <= x.to ? [{ from: x.from, to: x.to }] : []);
  const m = r.money && typeof r.money === "object" ? (r.money as Record<string, unknown>) : null;
  return {
    dates: strings(r.dates, 40).filter(isDay),
    docs: strings(r.docs, 40),
    periods: objects(r.periods).flatMap(span).slice(0, 4),
    events: objects(r.events).flatMap((x) => span(x).map((s) => ({ ...s, title: typeof x.title === "string" ? x.title : "出来事" }))).slice(0, 3),
    ...(r.days === true ? { days: true as const } : {}),
    ...(m ? { money: { items: strings(m.items, 8), names: strings(m.names, 15), dir: m.dir === "out" || m.dir === "in" ? m.dir : "both", balance: m.balance === true, fixed: m.fixed === true } } : {}),
  };
};
