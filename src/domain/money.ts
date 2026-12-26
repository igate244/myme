// src/domain/money.ts — 家計（マネーフォワード ME の明細 CSV を読んで、1年を見返す）。2026-12-26 追加
//
// マネフォのアプリの「入出金データをダウンロード」で出る CSV（1年で1ファイル）を取り込む。MYME の中では直さない（直すのはマネフォ）。
//   * 列は名前で探す：計算対象, 日付, 内容, 金額（円）, 保有金融機関, 大項目, 中項目, メモ, 振替, ID
//   * 出し直した年は丸ごと入れかえる（planImport）。年はファイル名でなく中の日付で見る
//   * 合計は「計算対象」のものだけ（マネフォと同じ。口座どうしの振替も計算対象から外れている）
//   * 家計簿をつける前の年は、口座の一部しか無く分類もあてにならないので「口座の出入り」だけを見せる（使ったお金として比べない）
// このリポジトリは公開。本物の明細・金額・店名はコードにもテストにも書かない。

export interface MoneyRow {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  name: string;
  /** 入金はプラス、出金はマイナス */
  amount: number;
  /** 保有金融機関 */
  bank: string;
  /** 大項目 */
  cat: string;
  /** 中項目 */
  sub?: string;
  memo?: string;
  /** 計算対象ではない（振替・本人が外したもの） */
  skip?: true;
}

export interface MoneyFile {
  name: string;
  /** ファイルの更新日時（ミリ秒）。同じ年が2つあるときは新しいほうを使う */
  modified: number;
  rows: MoneyRow[];
}

export class MoneyImportError extends Error {}

export const NO_CATEGORY = "未分類";
/** 家計簿として見る最初の年。つけ始めは2026年（本人の言葉）だが、2025年もカードと銀行が1年分つながっているので同じ見方をする。画面で変えられる */
export const DEFAULT_START_YEAR = 2025;

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/* ------------------------------------------------------------ CSV を読む */

/** アプリの CSV は UTF-8（BOM つき）。Web 版で出したものなど、UTF-8 で読めなければ Shift_JIS として読む */
export const decodeCsv = (bytes: ArrayBuffer | Uint8Array): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
};

/** CSV → 行と列（"" で囲んだ中のカンマ・改行・"" にも対応） */
export const parseCsv = (source: string): string[][] => {
  const s = source.replace(/^\uFEFF/, "");
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) out.push([...row, cell]);
  return out.filter((r) => r.some((x) => x !== ""));
};

export const toDate = (v: string): string | null => {
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(y, mo - 1, d);
  if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d) return null;
  return `${m[1]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

export const toAmount = (v: string): number | null => {
  const s = v.replace(/[,¥￥円\s]/g, "").replace(/^[−－▲]/, "-");
  return /^[-+]?\d+$/.test(s) ? Number(s) : null;
};

/** マネフォの明細 CSV を読む。読めない行が1つでもあれば、欠けたまま入れずにエラーにする */
export const parseMoneyCsv = (source: string): MoneyRow[] => {
  const [head, ...lines] = parseCsv(source);
  const col = (name: string): number => (head ?? []).findIndex((h) => h.trim().replace(/[（(]円[）)]$/, "") === name);
  const at = { on: col("計算対象"), date: col("日付"), name: col("内容"), amount: col("金額"), bank: col("保有金融機関"), cat: col("大項目"), sub: col("中項目"), memo: col("メモ"), move: col("振替"), id: col("ID") };
  if (at.on < 0 || at.date < 0 || at.name < 0 || at.amount < 0 || at.id < 0) throw new MoneyImportError("マネーフォワードの明細のCSVではないみたい");
  const seen = new Map<string, number>();
  return lines.map((line, i) => {
    const v = (n: number): string => (n < 0 ? "" : (line[n] ?? "").trim());
    const date = toDate(v(at.date));
    const amount = toAmount(v(at.amount));
    if (!date || amount === null) throw new MoneyImportError(`${i + 2}行目が読めなかった`);
    // ID が空のときだけ、中身から作る（同じ中身が2つあれば番号で分ける）
    let id = v(at.id);
    if (!id) {
      const base = `${date}|${v(at.name)}|${amount}|${v(at.bank)}`;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      id = `${base}|${n}`;
    }
    const row: MoneyRow = { id, date, name: v(at.name) || "（内容なし）", amount, bank: v(at.bank), cat: v(at.cat) || NO_CATEGORY };
    if (v(at.sub) && v(at.sub) !== NO_CATEGORY) row.sub = v(at.sub);
    if (v(at.memo)) row.memo = v(at.memo);
    if (v(at.on) !== "1" || v(at.move) === "1") row.skip = true;
    return row;
  });
};

/** 保存してある1件を読む */
export const normalizeMoneyRow = (raw: unknown): MoneyRow | null => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const date = toDate(text(r.date));
  const amount = Number(r.amount);
  if (!text(r.id) || !date || !Number.isFinite(amount)) return null;
  return {
    id: text(r.id),
    date,
    name: text(r.name),
    amount,
    bank: text(r.bank),
    cat: text(r.cat) || NO_CATEGORY,
    ...(text(r.sub) ? { sub: text(r.sub) } : {}),
    ...(text(r.memo) ? { memo: text(r.memo) } : {}),
    ...(r.skip === true ? { skip: true as const } : {}),
  };
};

/* ------------------------------------------------------------ 取り込み（出し直した年は入れかえる） */

export const yearOf = (r: { date: string }): number => Number(r.date.slice(0, 4));
export const monthKey = (r: { date: string }): string => r.date.slice(0, 7);
const days = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const sameRow = (a: MoneyRow, b: MoneyRow): boolean =>
  a.date === b.date && a.name === b.name && a.amount === b.amount && a.bank === b.bank && a.cat === b.cat && a.sub === b.sub && a.memo === b.memo && Boolean(a.skip) === Boolean(b.skip);

export interface YearChange {
  year: number;
  total: number;
  /** 前に取り込んだことがある年か */
  again: boolean;
  added: number;
  changed: number;
  removed: number;
}

export interface MoneyPlan {
  years: YearChange[];
  rows: MoneyRow[];
}

/** これより短い範囲しか入っていないファイル（Web 版の1か月分など）は、その範囲の日だけ入れかえる */
const WHOLE_YEAR_DAYS = 45;

/** 取り込んだらどうなるか。書く前に件数を見せるのにも使う */
export const planImport = (current: MoneyRow[], files: MoneyFile[]): MoneyPlan => {
  let rows = current;
  for (const f of [...files].sort((a, b) => a.modified - b.modified)) {
    if (f.rows.length === 0) continue;
    const dates = f.rows.map((r) => r.date).sort();
    const [from, to] = [dates[0], dates[dates.length - 1]];
    const whole = days(from, to) > WHOLE_YEAR_DAYS;
    const years = new Set(f.rows.map(yearOf));
    const ids = new Set(f.rows.map((r) => r.id));
    const replaced = (r: MoneyRow): boolean => ids.has(r.id) || (whole ? years.has(yearOf(r)) : r.date >= from && r.date <= to);
    // 同じ ID が1つのファイルに2回あっても1件にする
    rows = [...rows.filter((r) => !replaced(r)), ...new Map(f.rows.map((r) => [r.id, r])).values()];
  }
  const before = new Map(current.map((r) => [r.id, r]));
  const after = new Map(rows.map((r) => [r.id, r]));
  const touched = new Set(files.flatMap((f) => f.rows.map(yearOf)));
  const years = [...touched]
    .sort((a, b) => b - a)
    .map((year): YearChange => {
      const now = rows.filter((r) => yearOf(r) === year);
      return {
        year,
        total: now.length,
        again: current.some((r) => yearOf(r) === year),
        added: now.filter((r) => !before.has(r.id)).length,
        changed: now.filter((r) => before.has(r.id) && !sameRow(before.get(r.id) as MoneyRow, r)).length,
        removed: current.filter((r) => yearOf(r) === year && !after.has(r.id)).length,
      };
    });
  return { years, rows };
};

/** 月ごとにまとめる（保存は1か月で1文書） */
export const moneyByMonth = (rows: MoneyRow[]): Map<string, MoneyRow[]> => {
  const out = new Map<string, MoneyRow[]>();
  for (const r of rows) {
    const list = out.get(monthKey(r));
    if (list) list.push(r);
    else out.set(monthKey(r), [r]);
  }
  for (const list of out.values()) list.sort(newestFirst);
  return out;
};

/* ------------------------------------------------------------ 集計 */

const newestFirst = (a: MoneyRow, b: MoneyRow): number => b.date.localeCompare(a.date) || a.amount - b.amount || a.id.localeCompare(b.id);
export const sortMoney = (rows: MoneyRow[]): MoneyRow[] => [...rows].sort(newestFirst);

export interface Flow {
  out: number;
  in: number;
}
/** 使った（出た）・入ったの合計。どちらもプラスの数 */
export const flowOf = (rows: MoneyRow[]): Flow => {
  const f: Flow = { out: 0, in: 0 };
  for (const r of rows) {
    if (r.amount < 0) f.out -= r.amount;
    else f.in += r.amount;
  }
  return f;
};

export const counted = (rows: MoneyRow[]): MoneyRow[] => rows.filter((r) => !r.skip);

/** 1〜12月の出入り */
export const monthlyFlow = (rows: MoneyRow[]): Flow[] => {
  const out = Array.from({ length: 12 }, (): Flow => ({ out: 0, in: 0 }));
  for (const r of rows) {
    const m = out[Number(r.date.slice(5, 7)) - 1];
    if (r.amount < 0) m.out -= r.amount;
    else m.in += r.amount;
  }
  return out;
};

export interface NamedSum {
  name: string;
  value: number;
}
/** 何に使ったか（大項目ごと、多い順） */
export const byCategory = (rows: MoneyRow[]): NamedSum[] => {
  const m = new Map<string, number>();
  for (const r of rows) if (r.amount < 0) m.set(r.cat, (m.get(r.cat) ?? 0) - r.amount);
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};

/** 毎月同じ額で動くもの（ローンなど）を外す。大きい順に並べたとき、同じものが並ぶだけで振り返りにならないため */
const notMonthly = (rows: MoneyRow[]): MoneyRow[] => {
  const months = new Map<string, Set<string>>();
  const key = (r: MoneyRow): string => `${r.name}|${r.amount}`;
  for (const r of rows) months.set(key(r), (months.get(key(r)) ?? new Set<string>()).add(monthKey(r)));
  return rows.filter((r) => (months.get(key(r))?.size ?? 0) < 3);
};
const biggest = (a: MoneyRow, b: MoneyRow): number => Math.abs(b.amount) - Math.abs(a.amount) || b.date.localeCompare(a.date);

/** 大きかった出費 */
export const bigSpends = (rows: MoneyRow[], limit = 5): MoneyRow[] => notMonthly(rows.filter((r) => r.amount < 0)).sort(biggest).slice(0, limit);
/** 大きな出入り（入金もふくむ） */
export const bigMoves = (rows: MoneyRow[], limit = 5): MoneyRow[] => notMonthly(rows).sort(biggest).slice(0, limit);

export interface Account {
  bank: string;
  rows: MoneyRow[];
}
/** 口座ごと（件数の多い順）。口座の出入りは、振替や計算対象外もふくめて全部を見る */
export const accountsOf = (rows: MoneyRow[]): Account[] => {
  const m = new Map<string, MoneyRow[]>();
  for (const r of rows) {
    const list = m.get(r.bank);
    if (list) list.push(r);
    else m.set(r.bank, [r]);
  }
  return [...m].map(([bank, list]) => ({ bank: bank || "（口座名なし）", rows: list })).sort((a, b) => b.rows.length - a.rows.length);
};

/** 通販サイトの履歴（同じ買い物がカードの明細にも出る） */
const SHOP = /amazon|アマゾン|楽天市場|yahoo!?\s*ショッピング|lohaco|ロハコ|アスクル|zozo|ヨドバシ|ビックカメラ|メルカリ|ニッセン|ベルメゾン/i;
export const isShopSite = (bank: string): boolean => SHOP.test(bank);
const DOUBLE_DAYS = 7;

/** 二重に数えられているかもしれない買い物：通販の履歴と、同じ金額・日付が7日以内のほかの明細（両方とも計算対象）。印をつけるだけで消さない */
export const findDoubles = (rows: MoneyRow[]): Array<[MoneyRow, MoneyRow]> => {
  const spends = rows.filter((r) => !r.skip && r.amount < 0);
  const others = spends.filter((r) => !SHOP.test(r.bank));
  const used = new Set<string>();
  const out: Array<[MoneyRow, MoneyRow]> = [];
  for (const shop of spends.filter((r) => SHOP.test(r.bank))) {
    const hit = others.filter((o) => !used.has(o.id) && o.amount === shop.amount && days(o.date, shop.date) <= DOUBLE_DAYS).sort((a, b) => days(a.date, shop.date) - days(b.date, shop.date))[0];
    if (!hit) continue;
    used.add(hit.id);
    out.push([shop, hit]);
  }
  return out;
};

export const normalizeStartYear = (v: unknown): number => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1990 && n <= 2200 ? n : DEFAULT_START_YEAR;
};

export const yen = (n: number): string => Math.round(n).toLocaleString("ja-JP");

/** 目もり用の短い金額：1200000 →「120万」、5000 →「5千」 */
export const shortYen = (n: number): string => (n === 0 ? "0" : n >= 100_000_000 ? `${n / 100_000_000}億` : n >= 10_000 ? `${n / 10_000}万` : n >= 1000 ? `${n / 1000}千` : String(n));

/** グラフの縦の目もり（0 から、きりのいい金額で3〜5本。いちばん上は最大の棒より上） */
export const axisTicks = (max: number): number[] => {
  const top = Math.max(1000, max);
  const base = 10 ** Math.floor(Math.log10(top / 4));
  const step = [1, 2, 5, 10].map((k) => k * base).find((s) => top / s <= 4) ?? base * 10;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
};
