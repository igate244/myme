// src/domain/moneyBalance.ts — 残高の推移（2026-12-26 本人「残高推移が一番欲しい」）
//
// 元はマネーフォワード ME の Web 版「資産推移」のいちばん下の「ダウンロード」で出る CSV（入出金の CSV とは別のもの）。
//   * 列：日付、合計、持っている種類（預金・株など）ごとの金額。口座ごとには分かれない。種類の列は人によって違うので名前で読む
//   * 今月は1日ごと、それより前は月末の1行だけ。出し直したら同じ日は上書き、ほかの日は残す（前に入れた日ごとの記録は、次の月に出し直しても消えない）
//   * 全体の合計を入出金から逆算しない（値動きが明細に無い）。銀行口座だけは moneyBank.ts で明細から出す
//   * 入るのはマネフォにつないだ口座だけで、ローンなどの借りているお金は引かれていない。なので残高は「残高」と書く（タブの名前だけは本人の希望で「資産」）
// 保存は設定 moneyBalance の1つだけ。何年分でも小さく収まるように、年ごとに1本の文字列にまとめる（PackedBalance）。
import { MoneyImportError, parseCsv, toAmount, toDate } from "./money";

export interface BalancePoint {
  /** YYYY-MM-DD */
  date: string;
  total: number;
  /** items と同じ並び */
  values: number[];
}
export interface Balance {
  /** 種類の名前（預金・現金など） */
  items: string[];
  /** 古い順、1日1つ */
  points: BalancePoint[];
}
export interface PackedBalance {
  items: string[];
  /** 年 → 「MMDD:合計:種類1:種類2」を ; でつないだもの */
  years: Record<string, string>;
}
export const NO_BALANCE: Balance = { items: [], points: [] };

const clean = (h: string): string => h.trim().replace(/[（(]円[）)]$/, "").trim();
/** 預金の列は「預金・現金」「預金・現金・暗号資産」など名前が変わるので、同じものとして続ける */
const itemName = (h: string): string => (h.startsWith("預金") ? "預金・現金" : h);

/** 残高の CSV か（見出しに「日付」と「合計」がある） */
export const isBalanceCsv = (source: string): boolean => {
  const head = (parseCsv(source.slice(0, 4000))[0] ?? []).map(clean);
  return head.includes("日付") && head.some((h) => h.startsWith("合計")) && !head.includes("金額");
};

export const parseBalanceCsv = (source: string): Balance => {
  const [head, ...lines] = parseCsv(source);
  const names = (head ?? []).map(clean);
  const [d, t] = [names.indexOf("日付"), names.findIndex((h) => h.startsWith("合計"))];
  if (d < 0 || t < 0) throw new MoneyImportError("マネーフォワードの資産推移のCSVではないみたい");
  const cols = names.flatMap((name, i) => (i !== d && i !== t && name ? [{ name: itemName(name), i }] : []));
  const byDate = new Map<string, BalancePoint>();
  lines.forEach((line, n) => {
    const num = (i: number): number => {
      const raw = (line[i] ?? "").trim();
      const v = raw === "" || raw === "-" ? 0 : toAmount(raw);
      if (v === null) throw new MoneyImportError(`${n + 2}行目が読めなかった`);
      return v;
    };
    const date = toDate(line[d] ?? "");
    if (!date || (line[t] ?? "").trim() === "") throw new MoneyImportError(`${n + 2}行目が読めなかった`);
    byDate.set(date, { date, total: num(t), values: cols.map((c) => num(c.i)) });
  });
  return { items: cols.map((c) => c.name), points: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) };
};

/** 足し合わせる。同じ日は next が勝つ。片方にしか無い種類は、無いほうを0とする */
export const mergeBalance = (current: Balance, next: Balance): Balance => {
  const items = [...new Set([...current.items, ...next.items])];
  const fit = (b: Balance): BalancePoint[] => {
    const at = items.map((name) => b.items.indexOf(name));
    return b.points.map((p) => ({ ...p, values: at.map((i) => (i < 0 ? 0 : (p.values[i] ?? 0))) }));
  };
  const all = new Map([...fit(current), ...fit(next)].map((p) => [p.date, p]));
  return { items, points: [...all.values()].sort((a, b) => a.date.localeCompare(b.date)) };
};

export const packBalance = (b: Balance): PackedBalance => {
  const years: Record<string, string[]> = {};
  for (const p of b.points) (years[p.date.slice(0, 4)] ??= []).push([p.date.slice(5, 7) + p.date.slice(8, 10), p.total, ...p.values].join(":"));
  return { items: b.items, years: Object.fromEntries(Object.entries(years).map(([y, list]) => [y, list.join(";")])) };
};
export const normalizeBalance = (raw: unknown): PackedBalance => {
  const r = (raw && typeof raw === "object" ? raw : {}) as { items?: unknown; years?: unknown };
  const years = r.years && typeof r.years === "object" ? Object.entries(r.years as Record<string, unknown>) : [];
  return {
    items: Array.isArray(r.items) ? r.items.filter((x): x is string => typeof x === "string") : [],
    years: Object.fromEntries(years.filter((e): e is [string, string] => /^\d{4}$/.test(e[0]) && typeof e[1] === "string")),
  };
};
export const unpackBalance = (p: PackedBalance): Balance => ({
  items: p.items,
  points: Object.entries(p.years)
    .flatMap(([y, text]) =>
      text.split(";").flatMap((cell): BalancePoint[] => {
        const [md = "", ...nums] = cell.split(":");
        const date = toDate(`${y}-${md.slice(0, 2)}-${md.slice(2)}`);
        const values = nums.map(Number);
        return date && values.length > 0 && values.every(Number.isFinite) ? [{ date, total: values[0], values: p.items.map((_, i) => values[i + 1] ?? 0) }] : [];
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date)),
});

export interface BalanceChange {
  from: string;
  to: string;
  count: number;
  added: number;
  changed: number;
}
/** 取り込む前に見せる件数 */
export const balanceChange = (current: Balance, next: Balance): BalanceChange => {
  const old = new Map(current.points.map((p) => [p.date, p.total]));
  return {
    from: next.points[0].date,
    to: next.points[next.points.length - 1].date,
    count: next.points.length,
    added: next.points.filter((p) => !old.has(p.date)).length,
    changed: next.points.filter((p) => old.has(p.date) && old.get(p.date) !== p.total).length,
  };
};

/* ------------------------------------------------------------ 見せ方 */

export interface Spot {
  date: string;
  value: number;
}
/** 合計（null）か、1つの種類の流れ */
export const series = (b: Balance, item: string | null): Spot[] => {
  const i = item === null ? -1 : b.items.indexOf(item);
  return b.points.map((p) => ({ date: p.date, value: i < 0 ? p.total : p.values[i] }));
};

/** n か月前の同じ日（その月に無い日なら月末） */
export const monthsBefore = (date: string, n: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10);
};
const NEAR_DAYS = 45;
const apart = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
/** その日にいちばん近い記録（昔の月は月末しか無いので、前後どちらでも）。離れすぎていたら null */
export const spotAt = (list: Spot[], date: string): Spot | null => {
  const hit = list.reduce<Spot | null>((best, s) => (best === null || apart(s.date, date) < apart(best.date, date) ? s : best), null);
  return hit && apart(hit.date, date) <= NEAR_DAYS ? hit : null;
};
/** いまと n か月前の差。くらべた日も返す（ちょうどその日とは限らないので、画面に出す） */
export const changeSince = (list: Spot[], months: number): { diff: number; from: string } | null => {
  const now = list.at(-1);
  const then = now && spotAt(list.slice(0, -1), monthsBefore(now.date, months));
  return now && then ? { diff: now.value - then.value, from: then.date } : null;
};

/** 月ごとの終わりの記録（新しい順）と、前の月との差 */
export const monthEnds = (list: Spot[]): Array<Spot & { diff: number | null }> => {
  const by = new Map(list.map((s) => [s.date.slice(0, 7), s]));
  const ends = [...by.values()];
  return ends.map((s, i) => ({ ...s, diff: i > 0 && monthsBefore(`${s.date.slice(0, 7)}-01`, 1).slice(0, 7) === ends[i - 1].date.slice(0, 7) ? s.value - ends[i - 1].value : null })).reverse();
};

/** 線を描く点を減らす（形は保ち、最後の点は必ず残す） */
export const thin = (list: Spot[], max: number): Spot[] => {
  if (list.length <= max) return list;
  const step = list.length / max;
  return Array.from({ length: max }, (_, i) => list[Math.min(list.length - 1, Math.ceil((i + 1) * step) - 1)]);
};

/** 線に使う点：始めの日・月の終わり・最後の日。1日ごとに描くと給料日や引き落としでギザギザになって、流れが見えないため（2026-12-26） */
export const outline = (list: Spot[], months: number | null): Spot[] => {
  const inside = within(list, months);
  if (inside.length < 3) return inside;
  const [first, last] = [inside[0], inside[inside.length - 1]];
  // 両はしのすぐそばの月の終わりは使わない（数日の間で折れて、短い角に見える）
  const ends = [...new Map(inside.map((s) => [s.date.slice(0, 7), s])).values()].filter((s) => apart(s.date, first.date) > 10 && apart(s.date, last.date) > 10);
  return [first, ...ends, last];
};
/** いまから n か月の間の記録（null はぜんぶ） */
export const within = (list: Spot[], months: number | null): Spot[] => {
  const now = list.at(-1);
  if (!now || months === null) return list;
  const from = monthsBefore(now.date, months);
  return list.filter((s) => s.date >= from);
};
/** 線の上下の幅と目もり。0からでなく、動きのある所を大きく見せる（目もりの金額を必ず添える） */
export const lineScale = (values: number[]): { lo: number; hi: number; ticks: number[] } => {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(max - min, Math.abs(max) * 0.05, 10_000);
  const lo = min >= 0 ? Math.max(0, min - span * 0.35) : min - span * 0.35;
  const hi = max + span * 0.12;
  const base = 10 ** Math.floor(Math.log10((hi - lo) / 4));
  const step = [1, 2, 5, 10].map((k) => k * base).find((s) => (hi - lo) / s <= 4) ?? base * 10;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  return { lo, hi, ticks };
};

/** Android では Chrome を名指しで開く。ふつうのリンクだとマネフォのアプリが開いて、ダウンロードが出てこないことがあるため */
export const browserUrl = (address: string, agent: string): string =>
  /Android/.test(agent) ? `intent://${address}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${address}`)};end` : `https://${address}`;
