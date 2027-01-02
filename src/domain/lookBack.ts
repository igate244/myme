// src/domain/lookBack.ts — 子どもの成長の「○年前のきょう」と「くらべる」（2027-01-02 本人の選び「1 ○年前のきょう」「2 おなじ年のころ」）
//
// 記録は読むだけで、何も書かない。作品も文の記録も、大きく見る画面と同じ形（Work。文の記録は log つき）で渡す。
import type { GrowthLog } from "./models";
import { NO_FILTER, buildGrowth, gradeChoices, kindsOf, logWork, type Child, type GrowthEntry, type GrowthGroup, type Work } from "./growth";
import { parseLocalDate } from "../utils/dateUtils";

const DAY = 24 * 60 * 60 * 1000;
/** ちょうどの日に無い時に、前後何日までを「今ごろ」とするか */
const NEAR = 3;

const worksOf = (e: GrowthEntry): Work[] => (e.type === "works" ? e.works : e.type === "log" ? [logWork(e.log)] : []);
const flat = (groups: GrowthGroup[]): GrowthEntry[] => groups.flatMap((g) => g.entries);

export interface LookBack {
  /** 何年前か（1から） */
  years: number;
  /** 月日がちょうど同じか。false は前後3日 */
  exact: boolean;
  work: Work;
}
export const lookBackLabel = (b: LookBack): string => `${b.years}年前の${b.exact ? "きょう" : "今ごろ"}`;

/** その日は、today から数えて何年前の、何日ちがいか。まだ1年たっていなければ null */
const since = (date: string, today: Date): { years: number; off: number } | null => {
  const d = parseLocalDate(date);
  if (!d) return null;
  // 年をまたぐ前後3日（1/2 と 12/31）も拾えるように、近い年を両方見る
  const gap = today.getFullYear() - d.getFullYear();
  const list = [gap - 1, gap, gap + 1].filter((n) => n >= 1).map((years) => {
    const last = new Date(today.getFullYear() - years, today.getMonth() + 1, 0).getDate();
    const then = new Date(today.getFullYear() - years, today.getMonth(), Math.min(today.getDate(), last));
    return { years, off: Math.round(Math.abs(d.getTime() - then.getTime()) / DAY) };
  });
  const best = list.sort((a, b) => a.off - b.off)[0];
  if (!best) return null;
  // 2/29 の記録は、うるう年でない年には 2/28 に出す
  const leap = d.getMonth() === 1 && d.getDate() === 29 && today.getMonth() === 1 && today.getDate() === 28 && new Date(today.getFullYear(), 1, 29).getMonth() !== 1;
  return leap ? { years: gap, off: 0 } : best;
};

/** 前の年の、きょうと同じ月日の記録。1件も無ければ前後3日のもの。写真のあるものから、古い年を先に。日付の分からないものは入れない */
export const lookBack = (logs: GrowthLog[], works: Work[], todayText: string, child: string | null): LookBack[] => {
  const today = parseLocalDate(todayText);
  if (!today) return [];
  const all = flat(buildGrowth(logs, works, [], { ...NO_FILTER, child })).flatMap((e) => {
    const at = e.date ? since(e.date, today) : null;
    return at && at.off <= NEAR ? [{ ...at, works: worksOf(e) }] : [];
  });
  const same = all.filter((x) => x.off === 0);
  const shot = (x: { works: Work[] }): number => (x.works.some((w) => w.photos.length > 0) ? 0 : 1);
  return (same.length > 0 ? same : all)
    .sort((a, b) => shot(a) - shot(b) || b.years - a.years || a.off - b.off)
    .flatMap((x) => x.works.map((work) => ({ years: x.years, exact: x.off === 0, work })));
};

export interface GradeColumn {
  child: string;
  nendo: number;
  works: Work[];
}
export interface GradeRow {
  /** 「年中」 */
  label: string;
  /** その学年を通った子。一覧の順 */
  columns: GradeColumn[];
}

/** 2人以上が通った学年を、小さいほうから。だれの記録も無い学年は出さない。誕生日の分からない子は入らない */
export const sameGrades = (children: Child[], logs: GrowthLog[], works: Work[], today: string): GradeRow[] => {
  const rows = new Map<string, GradeColumn[]>();
  for (const c of children) {
    const grades = gradeChoices(c.birthDate, today);
    if (grades.length === 0 || !knownBirth(c, grades)) continue;
    const mine = new Map(buildGrowth(logs, works, [], { ...NO_FILTER, child: c.id }).map((g) => [g.nendo, g.entries.flatMap(worksOf)]));
    // 古い学年から足していくので、並びは小さいほうから
    for (const g of [...grades].reverse()) rows.set(g.label, [...(rows.get(g.label) ?? []), { child: c.id, nendo: g.nendo, works: mine.get(g.nendo) ?? [] }]);
  }
  return [...rows]
    .filter(([, cols]) => cols.length > 1 && cols.some((c) => c.works.length > 0))
    .map(([label, columns]) => ({ label, columns }))
    .sort((a, b) => Number(b.label === BORN) - Number(a.label === BORN));
};
const BORN = "生まれた年";
/** 印でしぼる。学年と、子どもの列はそのまま */
export const tagGrades = (rows: GradeRow[], tag: string | null): GradeRow[] =>
  tag === null ? rows : rows.map((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, works: c.works.filter((w) => (w.log ? (w.log.tags as string[]) : kindsOf(w)).includes(tag)) })) }));
/** 誕生日が分からない子の gradeChoices は「2026年度」のような名前になる */
const knownBirth = (c: Child, grades: Array<{ nendo: number; label: string }>): boolean => c.birthDate !== undefined && grades[0].label !== `${grades[0].nendo}年度`;

/** はじめに開く学年：今いちばん下の子がいる学年（2人以上に記録があれば）。無ければ、2人以上に記録がある大きい学年 */
export const firstGrade = (rows: GradeRow[], today: string, children: Child[]): string | null => {
  const full = rows.filter((r) => r.columns.filter((c) => c.works.length > 0).length > 1);
  const youngest = [...children].filter((c) => c.birthDate).sort((a, b) => (b.birthDate as string).localeCompare(a.birthDate as string))[0];
  const now = youngest && gradeChoices(youngest.birthDate, today)[0]?.label;
  return (full.find((r) => r.label === now) ?? full.at(-1) ?? rows.at(-1))?.label ?? null;
};
