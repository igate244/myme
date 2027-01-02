// src/domain/likes.ts — 「知る」＝好きな〇〇を集める（2027-01-03 作り直し）
//
// 本人の声：「自己分析のところがどうしてもコレジャナイ感がずっと続いてる」「好きな〇〇というのはしっくりくる」
//   → 質問に答えて自分を説明するのをやめて、好きなものの名前を置いて集める形に。種類ごとに「今のいちばん」が並ぶ（案1）＋押すと昔の好きが時期ごとに出る（案2）。
// 考え方：
//   * 好きには日付がある（いつから）。分からない昔のものは、分からないままでいい。推測で埋めない（入れた日を「いつから」と言わない）
//   * 離れた好きは消さず「前に好きだった」で残す。「いちばん」を替えると、前のいちばんは「いつからいつまで」を持って過去へ移る
//   * 「あなたはこういう人」とまとめない。よく重なる言葉は、本人が付けた「どこが好き」を数えるだけ（AIは使わない）
// 置き場所：名前・種類・ひとことは今まで通り selfQA.collection（くわしく書いたものは favorites、刺さった言葉は strategies。どれも写さない・動かさない）。
//   日付・どこが好き・いちばん・自分で作った種類は、別の設定 likes に入れる。selfQA に足すと、前の版に戻して保存したときに消えるため
import type { FavoriteItem, StrategyItem } from "./models";
import { likedRows, type CollectionItem } from "./selfQA";

export interface LikeKind {
  id: string;
  /** 「好きな」に続く言葉 */
  label: string;
  /** 自分で作った種類 */
  own?: true;
}

/** 最初からある種類。id は保存に入る（music〜other は前からの CollectionItem.cat）ので変えないこと */
export const LIKE_KINDS: Array<LikeKind & { hint: string }> = [
  { id: "time", label: "時間", hint: "例：みんなが寝たあと" },
  { id: "sound", label: "音", hint: "例：遠くの踏切" },
  { id: "words", label: "言葉", hint: "例：まあ、なんとかなる" },
  { id: "manner", label: "ふるまい", hint: "例：先にあやまれる" },
  { id: "me", label: "自分", hint: "例：何かを直している時" },
  { id: "places", label: "場所", hint: "例：港の防波堤" },
  { id: "food", label: "食べもの・店", hint: "例：焼きおにぎり" },
  { id: "music", label: "音楽", hint: "例：好きなバンド・歌手・曲" },
  { id: "books", label: "本・漫画", hint: "例：何度も読む本・漫画" },
  { id: "screen", label: "映画・アニメ・ドラマ", hint: "例：何度も見る映画・アニメ" },
  { id: "owarai", label: "お笑い・YouTube", hint: "例：好きな芸人・チャンネル" },
  { id: "people", label: "人", hint: "例：憧れの人・影響を受けた人" },
  { id: "other", label: "もの", hint: "例：道具・ゲーム・スポーツ" },
];
/** 種類を作るときの「たとえば」と、空欄に日替わりで出すもの */
export const KIND_IDEAS = ["匂い", "手ざわり", "季節", "天気", "色", "道具", "文房具", "服", "字の形", "景色", "仕事の瞬間", "家族の時間", "遊び", "ひとりの過ごし方", "笑い", "終わり方", "沈黙"];

export interface LikeMark {
  /** いつから（YYYY・YYYY-MM・YYYY-MM-DD）。無ければ分からない */
  since?: string;
  /** いつまで好きだったか（YYYY-MM-DD）。あれば「前に好きだった」 */
  until?: string;
  /** どこが好きか（短い言葉） */
  points?: string[];
}
/** いちばんだった間。to が無いものが今のいちばん */
export interface TopSpan {
  key: string;
  from: string;
  to?: string;
}
export interface LikesBook {
  kinds: LikeKind[];
  /** 好きなものの id → 印 */
  marks: Record<string, LikeMark>;
  /** 種類の id → いちばんの移り変わり（古い順） */
  tops: Record<string, TopSpan[]>;
}
export const NO_LIKES: LikesBook = { kinds: [], marks: {}, tops: {} };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isWhen = (v: string): boolean => /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(v);
const isDate = (v: string): boolean => v.length === 10 && isWhen(v);

export const normalizeLikes = (raw: unknown): LikesBook => {
  const r = obj(raw);
  const seen = new Set(LIKE_KINDS.map((k) => k.id));
  const kinds: LikeKind[] = [];
  for (const k of Array.isArray(r.kinds) ? r.kinds : []) {
    const [id, label] = [text(obj(k).id), text(obj(k).label)];
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    kinds.push({ id, label, own: true });
  }
  const marks: LikesBook["marks"] = {};
  for (const [key, v] of Object.entries(obj(r.marks))) {
    const m = obj(v);
    const [since, until] = [text(m.since), text(m.until)];
    const points = [...new Set((Array.isArray(m.points) ? m.points : []).map(text).filter(Boolean))];
    const mark: LikeMark = { ...(isWhen(since) ? { since } : {}), ...(isDate(until) ? { until } : {}), ...(points.length ? { points } : {}) };
    if (Object.keys(mark).length) marks[key] = mark;
  }
  const tops: LikesBook["tops"] = {};
  for (const [kind, v] of Object.entries(obj(r.tops))) {
    const list = (Array.isArray(v) ? v : []).flatMap((x): TopSpan[] => {
      const [key, from, to] = [text(obj(x).key), text(obj(x).from), text(obj(x).to)];
      return key && isDate(from) ? [{ key, from, ...(isDate(to) ? { to } : {}) }] : [];
    });
    if (list.length) tops[kind] = list;
  }
  return { kinds, marks, tops };
};

/* ------------------------------------------------------------ 読む */

export const allKinds = (book: LikesBook): LikeKind[] => [...LIKE_KINDS, ...book.kinds];
const same = (a: string, b: string): boolean => a.normalize("NFKC").replace(/\s+/g, "").toLowerCase() === b.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
/** 「好きな匂い」と書いても「匂い」に */
export const cleanLabel = (label: string): string => label.trim().replace(/^好きな/, "").trim().slice(0, 20);
export const findKind = (book: LikesBook, label: string): LikeKind | undefined => allKinds(book).find((k) => same(k.label, cleanLabel(label)));

export interface LikeRow {
  key: string;
  /** この好きを指す id（名前だけの一覧・くわしく書いたもの・刺さった言葉） */
  ids: string[];
  kind: string;
  title: string;
  note?: string;
  points: string[];
  since?: string;
  until?: string;
  /** いちばんだった間（古い順。今のいちばんは to が無い） */
  spans: TopSpan[];
  /** 記録した時刻。並べるときだけに使う（好きになった日ではない） */
  at: number;
  item?: CollectionItem;
  fav?: FavoriteItem;
  quote?: StrategyItem;
}

/** この日から後に足した刺さった言葉は、見つけた日をそのまま「いつから」に使う。前のものは、まとめて入れた日かもしれないので使わない */
const DATED_FROM = "2027-01-03";
const NO_QUOTES: StrategyItem[] = [];
/** 好きなもの全部。strategies を渡すと、刺さった言葉も「好きな言葉」に並べる */
export const likeRows = (collection: CollectionItem[], favorites: FavoriteItem[], book: LikesBook, strategies: StrategyItem[] = NO_QUOTES): LikeRow[] => {
  const known = new Set(allKinds(book).map((k) => k.id));
  const make = (ids: string[], row: Omit<LikeRow, "ids" | "points" | "spans" | "key">, points: string[] = []): LikeRow => {
    const marks = ids.map((id) => book.marks[id]).filter(Boolean);
    const since = marks.find((m) => m.since)?.since;
    const until = marks.find((m) => m.until)?.until;
    return {
      ...row,
      key: ids[0],
      ids,
      points: [...new Set([...marks.flatMap((m) => m.points ?? []), ...points])],
      ...(since ? { since } : {}),
      ...(until ? { until } : {}),
      spans: (book.tops[row.kind] ?? []).filter((s) => ids.includes(s.key)),
    };
  };
  const rows = likedRows(collection, favorites).map((r) =>
    make([...new Set([r.item?.id, r.fav?.id].filter((x): x is string => Boolean(x)))], { kind: known.has(r.cat) ? r.cat : "other", title: r.title, note: r.item?.note, at: r.createdAt, item: r.item, fav: r.fav }, r.fav?.points),
  );
  for (const q of strategies) {
    if (q.kind !== "quote" || !q.title.trim() || rows.some((r) => r.kind === "words" && same(r.title, q.title))) continue;
    const row = make([q.id], { kind: "words", title: q.title.trim(), at: Date.parse(q.createdAt) || 0, quote: q });
    rows.push(!row.since && isDate(q.foundDate) && q.foundDate >= DATED_FROM ? { ...row, since: q.foundDate } : row);
  }
  return rows;
};

/** 自分で選んだ、今のいちばん */
export const chosenTop = (rows: LikeRow[]): LikeRow | undefined => rows.find((r) => !r.until && r.spans.some((s) => !s.to));
/** 大きく出すもの。選んでいなければ、大好き（★）→ 新しいもの */
export const topOf = (rows: LikeRow[]): LikeRow | undefined => {
  const now = rows.filter((r) => !r.until);
  const rank = (r: LikeRow): number => (r.fav?.level === 3 || r.quote?.pinned ? 1 : 0);
  return chosenTop(now) ?? [...now].sort((a, b) => rank(b) - rank(a) || b.at - a.at)[0];
};

export interface KindGroup {
  kind: LikeKind;
  rows: LikeRow[];
  top?: LikeRow;
  /** 今も好きなもの（いちばんのほか）。新しい順 */
  rest: LikeRow[];
}
export const kindGroup = (kind: LikeKind, all: LikeRow[]): KindGroup => {
  const rows = all.filter((r) => r.kind === kind.id);
  const top = topOf(rows);
  return { kind, rows, top, rest: rows.filter((r) => r !== top && !r.until).sort((a, b) => b.at - a.at) };
};

/** 画面の1行に入る分だけ、名前を並べる */
export const restNames = (rest: LikeRow[], width = 23): { names: string[]; more: number } => {
  const names: string[] = [];
  let used = 0;
  for (const r of rest) {
    const name = r.title.length > 16 ? `${r.title.slice(0, 15)}…` : r.title;
    if (names.length === 3 || (names.length > 0 && used + name.length > width)) break;
    names.push(name);
    used += name.length + 1;
  }
  return { names, more: rest.length - names.length };
};

/** 並べるための日付。年だけ・月だけのものは、その年・その月のはじめの側に置く */
const order = (when: string): string => when.padEnd(10, "-00");
const lastSpan = (r: LikeRow): TopSpan | undefined => [...r.spans].reverse().find((s) => s.to);
/** 種類の画面の線：離れた日・いちばんでなくなった日・好きになった日のうち、新しいもの */
const lineDate = (r: LikeRow): string => [r.until, lastSpan(r)?.to, r.since].filter((x): x is string => Boolean(x)).sort((a, b) => order(b).localeCompare(order(a)))[0] ?? "";
export const kindLine = (group: KindGroup): { dated: LikeRow[]; undated: LikeRow[] } => {
  const list = group.rows.filter((r) => r !== group.top);
  return {
    dated: list.filter(lineDate).sort((a, b) => order(lineDate(b)).localeCompare(order(lineDate(a))) || b.at - a.at),
    undated: list.filter((r) => !lineDate(r)).sort((a, b) => b.at - a.at),
  };
};

/** 「2027-01-02」→ 今年なら「1月2日」、前の年は「2026年12月」 */
export const whenText = (when: string, today: string): string => {
  const [y, m, d] = when.split("-");
  if (!m) return `${y}年`;
  if (!d) return `${y}年${Number(m)}月`;
  return y === today.slice(0, 4) ? `${Number(m)}月${Number(d)}日` : `${y}年${Number(m)}月`;
};
/** 同じ年の中なら、後ろの年は書かない */
const rangeText = (from: string | undefined, to: string, today: string): string => {
  const [a, b] = [from ? whenText(from, today) : "", whenText(to, today)];
  const y = `${to.slice(0, 4)}年`;
  return a === b ? b : `${a}〜${a.startsWith(y) && b.startsWith(y) ? b.slice(y.length) : b}`;
};
/** 線の横に出す時期 */
export const spanLabel = (r: LikeRow, today: string): string => {
  if (r.until) return `${rangeText(r.since, r.until, today)}　前に好きだった`;
  const s = lastSpan(r);
  if (s?.to) return `${rangeText(s.from, s.to, today)}　いちばんだった`;
  return r.since ? `${whenText(r.since, today)}から` : "";
};

/** 見つけた順（月ごと）。日付の分からないものは最後に */
export const foundOrder = (rows: LikeRow[]): Array<{ label: string; rows: LikeRow[] }> => {
  const out: Array<{ label: string; rows: LikeRow[] }> = [];
  const put = (label: string, r: LikeRow): void => {
    const last = out.at(-1);
    if (last?.label === label) last.rows.push(r);
    else out.push({ label, rows: [r] });
  };
  for (const r of rows.filter((x) => x.since).sort((a, b) => order(b.since!).localeCompare(order(a.since!)) || b.at - a.at)) {
    const [y, m] = r.since!.split("-");
    put(m ? `${y}年${Number(m)}月` : `${y}年`, r);
  }
  for (const r of rows.filter((x) => !x.since).sort((a, b) => b.at - a.at)) put("いつからかは分からない", r);
  return out;
};

/** よく重なる言葉：今も好きなもの2つ以上に付いた「どこが好き」。多い順 */
export const sharedWords = (rows: LikeRow[], max = 6): Array<{ word: string; count: number }> => {
  const n = new Map<string, number>();
  for (const r of rows) if (!r.until) for (const p of r.points) n.set(p, (n.get(p) ?? 0) + 1);
  return [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([word, count]) => ({ word, count }));
};
/** 足すときに選べる言葉（多く使った順） */
export const usedWords = (rows: LikeRow[]): string[] => {
  const n = new Map<string, number>();
  for (const r of rows) for (const p of r.points) n.set(p, (n.get(p) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w);
};

export interface Blank {
  label: string;
  /** まだ作っていない種類なら無い */
  kind?: string;
}
/** 空欄：自分で作ってまだ空の種類はいつも。ほかは、少ないうちは3つ、増えたら日替わりで1つだけ */
export const blanks = (rows: LikeRow[], book: LikesBook, today: string): Blank[] => {
  const used = new Set(rows.map((r) => r.kind));
  const own: Blank[] = book.kinds.filter((k) => !used.has(k.id)).map((k) => ({ label: k.label, kind: k.id }));
  const open: Blank[] = LIKE_KINDS.filter((k) => !used.has(k.id) && k.id !== "other").map((k) => ({ label: k.label, kind: k.id }));
  if (used.size < 3) return [...own, ...open.slice(0, 3)];
  const ideas = [...open, ...KIND_IDEAS.filter((l) => !findKind(book, l)).map((label) => ({ label }))];
  const day = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return own.length || ideas.length === 0 ? own : [ideas[day % ideas.length]];
};

/* ------------------------------------------------------------ 書く（どれも「今の中身 → 次の中身」） */

export const addKind = (book: LikesBook, id: string, label: string): LikesBook => {
  const name = cleanLabel(label);
  return !name || findKind(book, name) || allKinds(book).some((k) => k.id === id) ? book : { ...book, kinds: [...book.kinds, { id, label: name, own: true }] };
};
export const renameKind = (book: LikesBook, id: string, label: string): LikesBook => {
  const name = cleanLabel(label);
  return !name || findKind(book, name) ? book : { ...book, kinds: book.kinds.map((k) => (k.id === id ? { ...k, label: name } : k)) };
};
/** 中身が空の種類だけ消す（入っているかは画面で見る） */
export const dropKind = (book: LikesBook, id: string): LikesBook => ({ ...book, kinds: book.kinds.filter((k) => k.id !== id) });

const closeTop = (spans: TopSpan[], today: string): TopSpan[] =>
  // 選んだその日に替えたものは、押しまちがいとみて残さない
  spans.flatMap((s) => (s.to ? [s] : s.from === today ? [] : [{ ...s, to: today }]));
/** 今のいちばんにする。前のいちばんは、そこまでの間を持って過去へ */
export const setTop = (book: LikesBook, kind: string, ids: string[], today: string): LikesBook => {
  const spans = book.tops[kind] ?? [];
  if (spans.some((s) => !s.to && ids.includes(s.key))) return book;
  const closed = closeTop(spans, today);
  // 同じ日に外して選び直したら、続きにする
  const back = closed.findIndex((s) => s.to === today && ids.includes(s.key));
  const next = back >= 0 ? closed.map((s, i) => (i === back ? { key: s.key, from: s.from } : s)) : [...closed, { key: ids[0], from: today }];
  return { ...book, tops: { ...book.tops, [kind]: next } };
};
export const unsetTop = (book: LikesBook, kind: string, ids: string[], today: string): LikesBook => {
  const spans = book.tops[kind] ?? [];
  return spans.some((s) => !s.to && ids.includes(s.key)) ? { ...book, tops: { ...book.tops, [kind]: closeTop(spans, today) } } : book;
};
export const setMark = (book: LikesBook, ids: string[], part: LikeMark): LikesBook => {
  const before: LikeMark = Object.assign({}, ...[...ids].reverse().map((id) => book.marks[id] ?? {}));
  const marks = { ...book.marks };
  for (const id of ids) delete marks[id];
  const next = normalizeLikes({ marks: { x: { ...before, ...part } } }).marks.x;
  if (next) marks[ids[0]] = next;
  return { ...book, marks };
};
/** 「前に好きだった」にする。いちばんだったら、そこで終わりにする */
export const endLike = (book: LikesBook, kind: string, ids: string[], today: string): LikesBook => setMark(unsetTop(book, kind, ids, today), ids, { until: today });
export const againLike = (book: LikesBook, ids: string[]): LikesBook => setMark(book, ids, { until: undefined });
/** 種類を変える：いちばんだった間も一緒に移す（新しい種類の今のいちばんは替えない） */
export const moveLike = (book: LikesBook, from: string, to: string, ids: string[], today: string): LikesBook => {
  if (from === to) return book;
  const mine = closeTop((book.tops[from] ?? []).filter((s) => ids.includes(s.key)), today);
  return { ...book, tops: { ...book.tops, [from]: (book.tops[from] ?? []).filter((s) => !ids.includes(s.key)), [to]: [...mine, ...(book.tops[to] ?? [])] } };
};
/** 書きまちがいを消したとき、印も消す */
export const dropLike = (book: LikesBook, ids: string[]): LikesBook => {
  const marks = { ...book.marks };
  for (const id of ids) delete marks[id];
  return { ...book, marks, tops: Object.fromEntries(Object.entries(book.tops).map(([k, v]) => [k, v.filter((s) => !ids.includes(s.key))])) };
};

/* ------------------------------------------------------------ 文にする（AIに聞く・書き出し） */

/** 1件のくわしい中身（ひとこと・どこが好き・時期）。無ければ空 */
export const likeDetail = (r: LikeRow): string[] =>
  [
    r.note ?? "",
    r.fav?.reason ?? "",
    r.points.length ? `惹かれる所 ${r.points.join("・")}` : "",
    r.since ? `好きになった時期 ${r.since}` : "",
    r.until ? `${r.until}まで好きだった（今は離れている）` : "",
    ...r.spans.map((s) => `この種類のいちばん：${s.from}〜${s.to ?? "今"}`),
    r.fav?.since ? `いつから ${r.fav.since}` : "",
    r.fav?.memo ?? "",
  ].filter(Boolean);
/** 種類ごとに名前を並べた行。刺さった言葉は別に渡しているので、いちばんに選んだものだけ */
export const likeLines = (rows: LikeRow[], book: LikesBook): string[] =>
  allKinds(book).flatMap((k) => {
    const mine = rows.filter((r) => r.kind === k.id);
    const top = chosenTop(mine);
    const now = mine.filter((r) => !r.until && r !== top && !r.quote).map((r) => r.title);
    const past = mine.filter((r) => r.until).map((r) => r.title);
    const parts = [top && `今のいちばん＝${top.title}`, now.join("、"), past.length > 0 && `前に好きだった（今は離れている）：${past.join("、")}`].filter(Boolean);
    return parts.length ? [`- 好きな${k.label}：${parts.join("／")}`] : [];
  });
