// src/domain/askDocs.ts — 日記とお金のほかの記録を、1件ずつ「題名と中身」の形にそろえる（AIが目次から選び、選んだ分だけ中身を渡す。2026-12-26）
//
// 目次に出すのは番号・種類・日付・題名だけ。中身は、軽いモデルが選んだものと、言葉の検索で当たったものだけを渡す。
import { clip, flat, inSpan, type AskRecords, type Span } from "./askRecords";
import { kidsOf, kindsLabel, kindsOf, writtenBy } from "./growth";
import type { StrategyItem } from "./models";
import { monthLabel } from "./monthPlan";
import { personLine, relationsOf } from "./people";
import { COLLECTION_CATS, QUESTIONS, likedRows, pastAnswers } from "./selfQA";
import { repeatLabel } from "./todos";

export interface AskDoc {
  /** 目次の番号（b1 など）。1回の質問の中だけで使う */
  id: string;
  kind: string;
  /** YYYY-MM-DD（無いものは空） */
  date: string;
  title: string;
  body: string;
}

const strings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => (/id$|At$|date$/i.test(k) ? [] : strings(x))) : [];

/** 手紙は、手紙のことを聞かれたときだけ渡す（2026-12-26 本人に伝えた約束） */
export const asksLetters = (question: string): boolean => /手紙|遺(す|し|書|言)|残す言葉|メッセージ/.test(question);

/** titleMax：題名をどこまで入れるか（目次では短く、書き出し（exportText.ts）では全部） */
export const buildDocs = (r: AskRecords, withLetters: boolean, titleMax = 60): AskDoc[] => {
  const out: AskDoc[] = [];
  const count = new Map<string, number>();
  const add = (mark: string, kind: string, date: string | undefined, title: string, ...body: Array<string | number | false | undefined>): void => {
    const n = (count.get(mark) ?? 0) + 1;
    count.set(mark, n);
    out.push({ id: `${mark}${n}`, kind, date: date ?? "", title: clip(title, titleMax), body: body.filter(Boolean).join("／") });
  };
  const nameOf = (id: string): string => (id === "self" ? "自分" : (r.family.find((f) => f.id === id)?.name ?? ""));
  const names = (ids?: string[]): string => (ids ?? []).map(nameOf).filter(Boolean).join("・");
  const field = (s: StrategyItem): string => s.fields.map((f) => r.truthFields.find((t) => t.id === f)?.label ?? "").filter(Boolean).join("・");

  for (const b of r.books) {
    const last = b.finishes.at(-1)?.date;
    add(
      "b", b.kind === "comic" ? "漫画" : "本", last, `${b.title}${b.authors.length ? `（${b.authors.join("・")}）` : ""}`,
      b.score !== undefined && `${b.score}点`, b.finishes.length > 1 && `読み終えた日 ${b.finishes.map((f) => f.date).join("・")}`, b.series && `シリーズ ${b.series}`, b.format, b.tags.length > 0 && `タグ ${b.tags.join("・")}`,
      b.note && `感想：${b.note}`, b.quotes.length > 0 && `引用：${b.quotes.map((q) => `「${q}」`).join("")}`,
    );
  }
  for (const l of r.lifeLogs) add("l", "年表", l.date, l.title, l.detail, l.people?.length && `関係する人 ${names(l.people)}`, l.tags.length > 0 && `タグ ${l.tags.join("・")}`);
  for (const g of r.growthLogs) add("g", "子どもの記録", g.date, `${names(kidsOf(g)) || "子ども"}：${clip(g.content, 40)}`, !g.date && g.nendo !== undefined && `${g.nendo}年度（日付は分からない）`, g.content, writtenBy(g));
  // 作品は何千点にもなるので、ひとことのあるものだけ目次に出す（数は要約で渡す）
  const words = new Map<string, string[]>();
  for (const x of r.workWords) words.set(x.workId, [...(words.get(x.workId) ?? []), `${x.byName}「${x.text}」`]);
  for (const w of r.works) if (w.note || words.has(w.id)) add("w", "子どもの作品", w.date, `${names(kidsOf(w)) || "子ども"}の${kindsLabel(kindsOf(w)) || "写真"}`, !w.date && w.nendo !== undefined && `${w.nendo}年度（日付は分からない）`, w.note && `ひとこと：${w.note}`, words.has(w.id) && `家族のひとこと：${words.get(w.id)?.join("、")}`, w.photos.length > 1 && `写真${w.photos.length}枚`);
  for (const s of r.strategies) {
    const kind = s.kind === "quote" ? "名言" : s.kind === "definition" ? "言葉の定義" : "真理図鑑";
    add("s", kind, s.foundDate, s.title, s.detail, s.source && `出どころ ${s.source}`, field(s) && `分野 ${field(s)}`, ...s.notes.map((n) => `${n.date}に実感：${n.text}`));
  }
  const liked = new Set<string>();
  for (const x of likedRows(r.qa.collection, r.favorites)) {
    if (x.fav) liked.add(x.fav.id);
    const cat = COLLECTION_CATS.find((c) => c.id === x.cat)?.label ?? "そのほか";
    if (x.item?.note || x.fav?.reason || x.fav?.memo || x.fav?.points.length) add("f", "好きなもの", "", x.title, cat, x.item?.note, x.fav?.reason, x.fav?.points.length && `惹かれる所 ${x.fav.points.join("・")}`, x.fav?.since && `いつから ${x.fav.since}`, x.fav?.memo);
  }
  for (const f of r.favorites) {
    if (f.feeling !== "dislike") continue;
    add("f", "苦手なもの", "", f.title, r.favoriteGenres.find((g) => g.id === f.genreId)?.label, f.reason, f.points.length > 0 && `引っかかる所 ${f.points.join("・")}`, f.memo);
  }
  for (const i of r.favoriteInsights) add("f", "好きなものを見つめ直した気づき", i.date, clip(i.text, 40), i.text);
  for (const q of QUESTIONS) for (const a of pastAnswers(r.qa, q.id)) if (a.text !== r.qa.answers[q.id]?.mine) add("h", "自分の説明書の前の答え", a.date, q.text, `${a.text}${a.ai ? "（AIの下書きのまま）" : ""}`);
  for (const h of r.qa.history ?? []) if (h.reason) add("h", "自分の説明書を見直した理由", h.date, h.reason, h.summary, h.values.length > 0 && `そのときの価値観 ${h.values.join("・")}`);
  for (const b of r.buckets) {
    const done = b.status === "done"; // 達成した日がわからないものに、目標の日を「達成した日」として渡さない
    add("v", "VISION（やりたいこと）", done ? b.doneDate : b.deadline, `${b.title}【${done ? "できた" : b.status === "doing" ? "やっている" : "まだ"}】`, done && !b.doneDate && "達成した日は分からない", done && b.deadline && `目標 ${b.deadline}`, b.detail, b.checklist.length > 0 && `段取り ${b.checklist.map((c) => `${c.isDone ? "✓" : "・"}${c.label}`).join(" ")}`, b.people?.length && `だれと ${names(b.people)}`, b.target && `${nameOf(b.target.person)}が${b.target.age}歳までに`);
  }
  for (const p of r.people.people) {
    const rel = relationsOf(p.id, r.people).map((x) => `${x.person.name}は${x.label}`);
    add("p", "人", "", `${p.name}${p.nickname ? `（${p.nickname}）` : ""}`, personLine(p), p.birthDate ? `誕生日 ${p.birthDate}` : p.birthMd && `誕生日 ${p.birthMd}（年は分からない）`, p.deathDate && `亡くなった日 ${p.deathDate}`, p.groups?.length && `グループ ${p.groups.join("・")}`, p.aliases?.length && `呼び方 ${p.aliases.join("・")}`, p.note, rel.length > 0 && rel.join("、"));
  }
  const known = new Set(r.people.people.map((p) => flat(p.name)));
  for (const c of r.companions) if (!known.has(flat(c.name))) add("p", "人（前の人物名鑑）", "", c.name, c.relation, c.birthDate && `誕生日 ${c.birthDate}`, c.note, c.learnings);
  for (const t of r.todos) add("t", t.doneAt ? "済んだToDo" : "ToDo", t.doneAt ?? t.due, t.title, t.due && `期限 ${t.due}`, t.repeat && repeatLabel(t.repeat), t.important && "重要");
  if (r.monthPlan) add("k", "月初の作戦会議（AIが出したもの）", r.monthPlan.date, `${monthLabel(r.monthPlan.month)}の見通し`, r.monthPlan.outlook, ...r.monthPlan.points, ...r.monthPlan.proposals.map((p) => `提案：${p.title}${p.added ? "（入れた）" : ""}`));
  // 手紙のことを聞いた控えには手紙の中身が残っているので、手紙と同じ扱いにする（いちばん後ろに足す。目次の番号がずれないように）
  const past = (list: AskRecords["pastAsks"]): void => list.forEach((a) => add("q", "前にAIに聞いたこと", a.at, a.q, `AIの答え（本人の記録ではない）：${a.answer}`));
  const aboutLetters = (a: AskRecords["pastAsks"][number]): boolean => a.letters === true || asksLetters(`${a.q}\n${a.answer}`);
  past(r.pastAsks.filter((a) => !aboutLetters(a)));
  const mood = new Map(r.emotions.map((e) => [e.id, e.label]));
  for (const m of r.moodLogs) add("o", "気持ちの記録（前の形）", m.date, `${mood.get(m.emotion) ?? "気持ち"}：${clip(m.text, 40)}`, m.text);
  for (const e of r.experiments) add("o", "実験（前の形）", e.startDate, e.title, e.hypothesis && `仮説 ${e.hypothesis}`, e.result && `結果 ${e.result}`);
  for (const c of r.counterItems) {
    const logs = r.counterLogs.filter((l) => l.itemId === c.id).sort((a, b) => a.date.localeCompare(b.date));
    add("o", "カウンター（前の形）", logs.at(-1)?.date, c.title, logs.length ? `${logs[0].date}〜${logs.at(-1)?.date}に${logs.length}回記録、合わせて${logs.reduce((n, l) => n + l.value, 0)}` : "記録なし", c.targetValue !== undefined && `目標 ${c.targetValue}`);
  }
  const old = strings(r.selfBook).filter((s) => s.trim().length > 1);
  if (old.length) add("o", "前の形の自分の説明書", "", "昔のテーマ別の答え", ...old);
  if (withLetters) past(r.pastAsks.filter(aboutLetters));
  if (withLetters) for (const l of r.letters) add("y", "未来への手紙", l.date, l.title, l.forWho && `宛先 ${l.forWho}`, l.forPeople?.length && `宛先 ${names(l.forPeople)}`, l.openDate && `${l.openDate}にひらく`, l.content);
  return out;
};

/** 目次の行。多い種類は新しいものを残す */
const PER_KIND = 260;
export const catalogLines = (docs: AskDoc[]): string[] => {
  const by = new Map<string, AskDoc[]>();
  for (const d of docs) by.set(d.kind, [...(by.get(d.kind) ?? []), d]);
  return [...by].map(([kind, list]) => {
    const shown = list.length > PER_KIND ? [...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, PER_KIND) : list;
    return `【${kind}】${list.length}件${shown.length < list.length ? `（新しい${shown.length}件）` : ""}：${shown.map((d) => `${d.id}${d.date ? ` ${d.date}` : ""} ${clip(d.title, 34)}`).join("｜")}`;
  });
};

const BODY = 420;
const LONG = 1200;
export const docText = (d: AskDoc): string => `- [${d.kind}]${d.date ? ` ${d.date}` : ""} ${d.title}${d.body ? `：${clip(d.body, /手紙/.test(d.kind) ? LONG : BODY)}` : ""}`;

/** 選ばれた番号と、言葉で当たったものを、合わせて max 文字まで */
export const pickDocs = (docs: AskDoc[], ids: string[], words: string[], periods: Span[], max: number): AskDoc[] => {
  const want = new Set(ids);
  const keys = [...new Set(words.map(flat).filter((w) => w.length >= 2))];
  const scored = docs.map((d) => {
    const [title, body] = [flat(`${d.title}${d.kind}`), flat(d.body)];
    const hit = keys.reduce((n, k) => n + (title.includes(k) ? 3 : body.includes(k) ? 1 : 0), 0);
    const near = hit > 0 && d.date !== "" && periods.some((p) => inSpan(d.date, p)) ? 1 : 0;
    return { d, score: want.has(d.id) ? 1000 - ids.indexOf(d.id) : hit + near };
  });
  const out: AskDoc[] = [];
  let used = 0;
  for (const { d, score } of scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score || b.d.date.localeCompare(a.d.date))) {
    const n = docText(d).length;
    if (used + n > max) {
      if (score >= 1000) continue;
      break;
    }
    out.push(d);
    used += n;
  }
  return out;
};
