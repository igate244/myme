// src/domain/askOverview.ts — AIに毎回渡す「全部の種類の要約」（2026-12-26。前は selfAsk.ts の中。種類の抜けを埋めて、くわしい中身は askDocs・moneyAsk・askDays に分けた）
//
// AIは使わず、ぜんぶアプリで作る（作り直しの費用がかからない）。ここに無い細かい中身は、質問に合わせて選んで渡す。
import { clip, shiftDay, type AskRecords } from "./askRecords";
import { monthTable } from "./askDays";
import { inputStats, mergeReading, statsHint } from "./dailyInput";
import { kidsOf, workNendo } from "./growth";
import type { UserProfile } from "./models";
import { moneyOverview, type MoneyView } from "./moneyAsk";
import { monthLabel } from "./monthPlan";
import { namesOf, peopleContext } from "./people";
import { finishedByDate, readingHint } from "./readingLog";
import { BOXES, COLLECTION_CATS, QUESTIONS, allLiked, likedRows } from "./selfQA";
import { repeatLabel } from "./todos";

/** 自己分析の項目（書き出し exportText.ts でも使う） */
export const PROFILE: Array<[keyof UserProfile, string]> = [
  ["fuel", "燃料（喜び）"], ["rules", "矜持（怒り）"], ["envy", "渇望（嫉妬）"], ["surface", "建前"], ["deep", "本音"], ["strengths", "強み"], ["weaknesses", "弱み"],
  ["mindDecision", "判断ロジック"], ["mindLearning", "学習スタイル"], ["socialStyle", "対人・交流"], ["bodyRhythm", "体のリズム"], ["bodyCare", "体の手入れ"],
];
const top = <T>(list: T[], key: (x: T) => string | undefined, n: number): string => {
  const m = new Map<string, number>();
  for (const x of list) {
    const k = key(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => `${k}（${c}）`).join("、");
};

/** near：質問や選んだ日記の文。そこに名前が出てくる人だけを説明に入れる（省くと全員） */
export const buildSelfContext = (r: AskRecords, money: MoneyView, opts: { deep?: boolean; near?: string } = {}): string => {
  const deep = Boolean(opts.deep);
  const out: string[] = [];
  const sec = (title: string, lines: string[]): void => {
    const body = lines.filter(Boolean);
    if (body.length) out.push(`■ ${title}\n${body.join("\n")}`);
  };
  const p = r.profile;

  sec("本人", [p?.birthDate ? `- 生年月日：${p.birthDate}` : "", p?.location ? `- 住んでいるところ：${p.location}` : ""]);
  sec("家族", r.family.map((m) => `- ${m.name}（${m.role === "partner" ? "パートナー" : m.role === "other" ? "家族" : "子ども"}${m.birthDate ? `、${m.birthDate}生まれ` : ""}）`));
  sec("毎年の日", r.annualEvents.map((e) => `- ${e.label}：${e.date}`));
  const people = opts.near === undefined ? r.people.people : r.people.people.filter((x) => namesOf(x).some((n) => (opts.near as string).includes(n)));
  if (people.length) sec(`まわりの人（${opts.near === undefined ? "全員" : "今回の記録に出てくる人だけ"}）`, peopleContext(people).split("\n").map((l) => `- ${l}`));

  // 横に並べた表とお金（種類をまたいで見るための土台）
  sec("月ごとのまとめ（アプリで集計。出費はカードが記録された日で数えている）", monthTable(r, money));
  sec("お金（マネーフォワードの記録。アプリで計算）", moneyOverview(money));

  // 日記
  if (r.entries.length) {
    const dates = r.entries.map((e) => e.date).sort();
    sec("日記の全体", [
      `- ${r.entries.length}件、${dates[0]}〜${dates.at(-1)}`,
      `- よく書いた場所：${top(r.entries, (e) => e.place, 8)}`.replace(/^- よく書いた場所：$/, ""),
      `- よく使うタグ：${top(r.entries.flatMap((e) => e.tags), (t) => t, 10)}`.replace(/^- よく使うタグ：$/, ""),
      `- 写真や動画のある日記：${r.entries.filter((e) => e.photos?.length).length}件（写真そのものは渡していない）`,
    ]);
  }

  // 自分
  if (r.qa.summary) sec("ひと言でいうと（自分の説明書）", [r.qa.summary]);
  for (const b of BOXES) {
    sec(
      `自分の説明書：${b.label}`,
      QUESTIONS.filter((q) => q.box === b.id).map((q) => {
        const a = r.qa.answers[q.id];
        if (a?.mine) return `- ${q.text} → ${a.mine}`;
        if (a?.ai) return `- ${q.text} → ${a.ai}（AIが日記から推測した下書き。本人は未確認）`;
        return "";
      }),
    );
  }
  if (r.qa.values.length) sec("大事にしている価値観（大事な順）", [r.qa.values.map((v, i) => `${i + 1}.${v}`).join(" ")]);
  const liked = allLiked(likedRows(r.qa.collection, r.favorites));
  sec(
    "好きなものの一覧",
    COLLECTION_CATS.map((c) => {
      const items = liked.filter((x) => x.cat === c.id).map((x) => x.title);
      return items.length ? `- ${c.label}：${items.join("、")}` : "";
    }),
  );
  const dislikes = r.favorites.filter((f) => f.feeling === "dislike").map((f) => f.title);
  if (dislikes.length) sec("苦手なもの", [`- ${dislikes.join("、")}`]);
  if (r.qa.prescription) sec("調子が落ちたときに効きそうなもの（前にAIが出したもの）", [r.qa.prescription]);
  sec("自己分析（前に書いたもの）", PROFILE.map(([k, label]) => (typeof p?.[k] === "string" && String(p[k]).trim() ? `- ${label}：${clip(String(p[k]), deep ? 300 : 120)}` : "")));
  const truths = r.strategies.filter((s) => s.kind !== "quote" && (s.title || s.detail)).sort((a, b) => Number(b.pinned) - Number(a.pinned));
  sec(`真理図鑑（自分で見つけた真理、${truths.length}件）`, truths.slice(0, deep ? 80 : 25).map((s) => `- ${clip(s.kind === "definition" ? `${s.title}：${s.detail ?? ""}` : s.title, 100)}${s.pinned ? "（大事）" : ""}`));
  const quotes = r.strategies.filter((s) => s.kind === "quote").sort((a, b) => Number(b.pinned) - Number(a.pinned));
  sec(`好きな名言（${quotes.length}件）`, quotes.slice(0, deep ? 50 : 12).map((s) => `- 「${clip(s.title, 80)}」${s.source ? ` ${clip(s.source, 30)}` : ""}`));

  // 読書
  const hint = readingHint(r.books);
  if (hint) {
    const recent = [...r.books].sort((a, b) => (b.finishes.at(-1)?.date ?? "").localeCompare(a.finishes.at(-1)?.date ?? "")).slice(0, deep ? 200 : 40);
    sec("読書記録（読み終えた本・漫画。新しい順に一部）", [
      hint,
      ...recent.map((b) => `- ${b.kind === "comic" ? "[漫画]" : "[本]"}${b.title}${b.authors.length ? `／${b.authors.join("・")}` : ""}${b.score !== undefined ? `／${b.score}点` : ""}${b.finishes.length ? `／読了${b.finishes.at(-1)?.date}` : ""}`),
    ]);
  }
  const st = statsHint(inputStats(mergeReading(r.inputs, finishedByDate(r.books)), r.ratings, deep ? 20 : 8));
  if (st) sec("インプット（本・曲・映画・言葉）と体調", [st]);
  const rated = Object.entries(r.ratings).filter(([k]) => k >= shiftDay(r.today, -120));
  if (rated.length) {
    const n = (v: number): number => rated.filter(([, x]) => x === v).length;
    sec("その日の体調（本人が付けた良・並・悪。最近120日）", [`- 良 ${n(3)}日・並 ${n(2)}日・悪 ${n(1)}日`]);
  }

  const marked = Object.entries(r.dayRatings).filter(([k]) => k >= shiftDay(r.today, -120));
  if (marked.length) sec("今日の一日（本人が付けた1〜4、4が最高。最近120日）", [`- ${[4, 3, 2, 1].map((v) => `${v}が${marked.filter(([, x]) => x === v).length}日`).join("・")}`]);

  // 年表・子ども
  const logs = [...r.lifeLogs].sort((a, b) => a.date.localeCompare(b.date));
  const life = deep ? 400 : 100;
  sec(`年表（人生の出来事、${logs.length}件${logs.length > life ? `のうち新しい${life}件` : ""}）`, logs.slice(-life).map((l) => `- ${l.date} ${clip(l.title, 50)}`));
  const growth = [...r.growthLogs].sort((a, b) => b.date.localeCompare(a.date));
  sec(`子どもの記録（${growth.length}件のうち新しいもの）`, growth.slice(0, deep ? 80 : 15).map((g) => `- ${g.date || (g.nendo === undefined ? "" : `${g.nendo}年度`)} ${kidsOf(g).flatMap((id) => r.family.find((f) => f.id === id)?.name ?? []).join("・") || "子ども"}：${clip(g.content, 50)}`));

  const byYear = new Map<number, number>();
  for (const w of r.works) byYear.set(workNendo(w) ?? 0, (byYear.get(workNendo(w) ?? 0) ?? 0) + 1);
  if (r.works.length) sec("子どもの作品（絵・工作・作文の写真）", [`- 全部で${r.works.length}点。${[...byYear].sort(([a], [b]) => b - a).map(([y, n]) => `${y ? `${y}年度` : "時期の分からないもの"} ${n}点`).join("・")}`]);

  // これから
  sec("VISION（人生でやりたいこと）", r.buckets.map((b) => `- ${b.title}${b.deadline ? `（${b.deadline}まで）` : ""}【${b.status === "done" ? "できた" : b.status === "doing" ? "やっている" : "まだ"}】`));
  sec("ToDo（まだのもの）", r.todos.filter((t) => !t.doneAt).map((t) => `- ${t.title}${t.due ? `（${t.due}）` : ""}${t.repeat ? `（${repeatLabel(t.repeat)}）` : ""}${t.important ? "【重要】" : ""}`));
  if (r.shopMemo.trim()) sec("買い物メモ", [clip(r.shopMemo, 400)]);
  if (r.monthPlan) sec("月初の作戦会議（AIが出した見通し）", [`- ${monthLabel(r.monthPlan.month)}：${clip(r.monthPlan.outlook, 160)}`]);
  if (r.letters.length) sec("未来への手紙", [`- ${r.letters.length}通ある（題名と中身は、手紙のことを聞かれたときだけ渡す）`]);

  // 見えていないもの
  if (r.failed.length) sec("今回読み込めなかった種類（記録が無いのではなく、読めなかった）", [`- ${r.failed.join("、")}`]);
  return out.join("\n\n");
};
