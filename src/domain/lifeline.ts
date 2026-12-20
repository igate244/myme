// src/domain/lifeline.ts — これから＝家族の「流れる年表」（2026-12-20 作り直し）
//
// 1年を1列にして横に並べる。各列に、その年に家族がいくつになるか・学年、入学などの節目、
// その年に置いたやりたいこと・手紙を出す。日付のないやりたいことは最後の「いつか」列に。
import type { FutureEntry } from "./future";
import type { Person } from "./timeline";

export type LifePerson = Person & { role?: string };

/** 小学校に入る年（4月）。4/2〜翌4/1生まれが同じ学年 */
export const schoolEntryYear = (birthDate: string): number => {
  const y = Number(birthDate.slice(0, 4));
  return birthDate.slice(5, 10) >= "04-02" ? y + 7 : y + 6;
};

/** その年の4月からの学年（小1〜高3）。それ以外は undefined */
export const gradeIn = (birthDate: string, year: number): string | undefined => {
  const n = year - schoolEntryYear(birthDate) + 1;
  if (n >= 1 && n <= 6) return `小${n}`;
  if (n >= 7 && n <= 9) return `中${n - 6}`;
  if (n >= 10 && n <= 12) return `高${n - 9}`;
  return undefined;
};

export interface Milestone {
  label: string;
  /** その年に節目が来る日（並べ替え用） */
  date: string;
}

/** その年の節目。子どもは入学・成人式、大人は節目の誕生日（30・40・50歳、60歳は還暦） */
export const milestonesIn = (p: LifePerson, year: number): Milestone[] => {
  const b = p.birthDate?.slice(0, 10);
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return [];
  const age = year - Number(b.slice(0, 4));
  const out: Milestone[] = [];
  const isChild = p.role === "child";
  if (isChild) {
    const entry = schoolEntryYear(b);
    if (year === entry) out.push({ label: "小学校入学", date: `${year}-04-01` });
    if (year === entry + 6) out.push({ label: "中学校入学", date: `${year}-04-01` });
    if (year === entry + 9) out.push({ label: "高校入学", date: `${year}-04-01` });
    if (year === entry + 12) out.push({ label: "高校卒業", date: `${year}-03-01` });
    if (year === entry + 14) out.push({ label: "成人式", date: `${year}-01-10` });
  } else if (age > 0 && age % 10 === 0 && age >= 30) {
    out.push({ label: age === 60 ? "還暦" : `${age}歳`, date: `${year}-${b.slice(5, 10)}` });
  }
  return out;
};

export interface LifeRow {
  person: LifePerson;
  /** その年になる年齢（誕生日が分からなければ null） */
  age: number | null;
  grade?: string;
  milestones: Milestone[];
}

export interface LifeColumn {
  key: string;
  year: number | null; // null は「いつか」
  rows: LifeRow[];
  items: FutureEntry[];
}

/** 列を作る。from 年から、少なくとも span 年ぶん、置いたものがあればその年まで */
export const buildLifeline = (people: LifePerson[], entries: FutureEntry[], fromYear: number, span = 20): LifeColumn[] => {
  const dated = entries.filter((e) => (e.kind === "bucket" || e.kind === "letter") && e.date);
  const someday = entries.filter((e) => e.kind === "bucket" && !e.date);
  const lastItemYear = dated.reduce((m, e) => Math.max(m, Number(e.date!.slice(0, 4))), fromYear);
  const toYear = Math.max(fromYear + span, lastItemYear);
  const cols: LifeColumn[] = [];
  for (let year = fromYear; year <= toYear; year++) {
    const rows = people.map((person) => {
      const b = person.birthDate?.slice(0, 10);
      const ok = !!b && /^\d{4}-\d{2}-\d{2}$/.test(b);
      const age = ok ? year - Number(b!.slice(0, 4)) : null;
      return {
        person,
        age: age !== null && age >= 0 ? age : null,
        grade: ok && person.role === "child" ? gradeIn(b!, year) : undefined,
        milestones: milestonesIn(person, year),
      };
    });
    // 期限を過ぎたものは最初の列（今年）に出す
    const items = dated.filter((e) => Math.max(Number(e.date!.slice(0, 4)), fromYear) === year).sort((a, b) => a.date!.localeCompare(b.date!));
    cols.push({ key: String(year), year, rows, items });
  }
  if (someday.length > 0) cols.push({ key: "someday", year: null, rows: [], items: someday });
  return cols;
};
