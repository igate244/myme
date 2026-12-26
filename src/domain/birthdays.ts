// src/domain/birthdays.ts — 近い順の誕生日（家族と、人間図鑑から取り込んだ知り合い）。2026-12-27、本人「知り合いの誕生日が良いな」
//
//   * 家族（familyMembers）と図鑑の人が同じ人なら1つにまとめる（呼び方は家族のほう）
//   * 亡くなった人・自分は出さない。年が分からない人は、何歳になるかを出さない。2/29 は平年なら 2/28
import { birthdayOf, type Person, type PersonCategory } from "./people";
import { daysBetween, nextOccurrence } from "./timeline";

export interface FamilyBirth {
  id: string;
  name: string;
  birthDate?: string;
}

export interface BirthdayRow {
  id: string;
  name: string;
  /** 次に来る日（YYYY-MM-DD） */
  date: string;
  daysLeft: number;
  /** その日に何歳になるか（年が分からなければ null） */
  turns: number | null;
  /** 「家族」「同僚」など、だれなのかのひと言 */
  tag: string;
  family: boolean;
  /** 図鑑の人のページ */
  personId?: string;
}

const flat = (s: string): string => s.replace(/\s+/g, "");
const TAG: Record<PersonCategory, string> = { family: "親族", work: "仕事", friend: "知り合い" };

/** 家族の人 → 図鑑の同じ人。1人は1回だけ組む */
const pairUp = (family: FamilyBirth[], people: Person[]): Map<string, Person> => {
  const pairs = new Map<string, Person>();
  const used = new Set<string>();
  const pass = (same: (m: FamilyBirth, p: Person) => boolean): void => {
    for (const m of family) {
      if (pairs.has(m.id)) continue;
      const p = people.find((x) => !used.has(x.id) && same(m, x));
      if (!p) continue;
      used.add(p.id);
      pairs.set(m.id, p);
    }
  };
  const named = (m: FamilyBirth, p: Person): boolean => [p.name, p.givenName, p.nickname, ...(p.aliases ?? [])].some((n) => n && flat(n) === flat(m.name));
  const sameDay = (m: FamilyBirth, p: Person): boolean => !!m.birthDate && birthdayOf(m)?.md === birthdayOf(p)?.md;
  pass((m, p) => named(m, p) && sameDay(m, p));
  pass((m, p) => named(m, p) && p.category === "family");
  pass((m, p) => p.category === "family" && !!m.birthDate && m.birthDate === p.birthDate);
  return pairs;
};

export const nextBirthdays = (family: FamilyBirth[], people: Person[], today: string): BirthdayRow[] => {
  const pairs = pairUp(family, people);
  const paired = new Set([...pairs.values()].map((p) => p.id));
  const rows: BirthdayRow[] = [];
  const add = (who: Pick<Person, "birthDate" | "birthMd">, row: Pick<BirthdayRow, "id" | "name" | "tag" | "family" | "personId">): void => {
    const b = birthdayOf(who);
    if (!b) return;
    const next = nextOccurrence(b.md, today);
    const turns = b.year === null ? null : Number(next.slice(0, 4)) - b.year;
    rows.push({ ...row, date: next, daysLeft: daysBetween(today, next), turns: turns !== null && turns > 0 ? turns : null });
  };
  for (const m of family) {
    const p = pairs.get(m.id);
    if (p?.deathDate) continue;
    add(m.birthDate || !p ? m : p, { id: `family-${m.id}`, name: m.name, tag: "家族", family: true, personId: p?.id });
  }
  for (const p of people) if (!paired.has(p.id) && !p.deathDate) add(p, { id: `person-${p.id}`, name: p.name, tag: p.relToMe ?? TAG[p.category], family: false, personId: p.id });
  return rows.sort((a, b) => a.daysLeft - b.daysLeft || Number(b.family) - Number(a.family) || a.name.localeCompare(b.name, "ja"));
};
