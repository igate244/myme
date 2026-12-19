// src/domain/timeline.ts — ライフログと子どもの記録を1本の年表にする（テスト済みの純粋関数）
import type { AnnualEvent, FamilyMember, GrowthLog, LifeLog } from "./models";

export type TimelineEntry =
  | { kind: "life"; id: string; date: string; createdAt: number; who: "self"; title: string; body?: string; tags: string[]; item: LifeLog }
  | { kind: "growth"; id: string; date: string; createdAt: number; who: string; title: string; body?: string; tags: string[]; item: GrowthLog }
  /** 誕生・毎年の日の始まり（記録ではなく、誕生日などから自動で出すもの） */
  | { kind: "event"; id: string; date: string; createdAt: number; who: string; title: string; body?: string; tags: string[]; people: string[] };

/** 年表に出す人（"self" は自分） */
export type Person = { id: string; name: string; birthDate?: string };

/** 新しい順に並べた年表。子どもの記録は本文の1行目を題にする */
export const buildTimeline = (lifeLogs: LifeLog[], growthLogs: GrowthLog[], extras: TimelineEntry[] = []): TimelineEntry[] => {
  const entries: TimelineEntry[] = [
    ...extras,
    ...lifeLogs.map((l) => ({ kind: "life" as const, id: l.id, date: l.date, createdAt: l.createdAt, who: "self" as const, title: l.title, body: l.detail, tags: l.tags, item: l })),
    ...growthLogs.map((g) => {
      const [first, ...rest] = g.content.split("\n");
      return { kind: "growth" as const, id: g.id, date: g.date, createdAt: g.createdAt, who: g.childId, title: first, body: rest.join("\n").trim() || undefined, tags: g.tags, item: g };
    }),
  ];
  return entries.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
};

/** 年ごとにまとめる（新しい年から） */
export const groupByYear = (entries: TimelineEntry[]): Array<{ year: string; entries: TimelineEntry[] }> => {
  const map = new Map<string, TimelineEntry[]>();
  for (const e of entries) {
    const year = /^\d{4}/.test(e.date) ? e.date.slice(0, 4) : "日付なし";
    const list = map.get(year) ?? [];
    list.push(e);
    map.set(year, list);
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => ({ year, entries: list }));
};

/** 今日と同じ月日の、去年以前の記録（「この日」）。無ければ前後3日まで広げる */
export const onThisDay = (entries: TimelineEntry[], today: string): { entries: TimelineEntry[]; exact: boolean } => {
  const md = today.slice(5, 10);
  const year = today.slice(0, 4);
  const past = entries.filter((e) => /^\d{4}-\d{2}-\d{2}/.test(e.date) && e.date.slice(0, 4) < year);
  const exact = past.filter((e) => e.date.slice(5, 10) === md);
  if (exact.length > 0) return { entries: exact, exact: true };
  const base = new Date(`2000-${md}T00:00:00`);
  const near = past.filter((e) => {
    const d = new Date(`2000-${e.date.slice(5, 10)}T00:00:00`);
    const diff = Math.abs(d.getTime() - base.getTime()) / 86400000;
    return Math.min(diff, 366 - diff) <= 3;
  });
  return { entries: near, exact: false };
};

/** 何年前か（「3年前」） */
export const yearsAgo = (date: string, today: string): number => Number(today.slice(0, 4)) - Number(date.slice(0, 4));

/** 子どもの名前（一覧から外した人は「（外した人）」） */
export const whoName = (who: string, members: FamilyMember[]): string =>
  who === "self" ? "自分" : members.find((m) => m.id === who)?.name ?? "（一覧にない人）";

/** その人に関係する記録か。自分の出来事は「関係する人」か、本文に名前が出てくるもの */
export const isRelated = (entry: TimelineEntry, personId: string, people: Person[]): boolean => {
  if (entry.kind === "event") return entry.people.length === 0 || entry.people.includes(personId);
  const name = personId === "self" ? null : people.find((p) => p.id === personId)?.name;
  const mentions = name ? [entry.title, entry.body].some((t) => t?.includes(name)) : false;
  if (entry.kind === "life") return (entry.item.people ?? ["self"]).includes(personId) || mentions;
  return entry.who === personId || mentions;
};

/** 誕生（生まれた日）と、毎年の日の始まりを年表用に作る */
export const fixedEvents = (people: Person[], annual: AnnualEvent[]): TimelineEntry[] => [
  ...people
    .filter((p) => p.birthDate && /^\d{4}-\d{2}-\d{2}/.test(p.birthDate))
    .map((p) => ({
      kind: "event" as const,
      id: `birth-${p.id}`,
      date: p.birthDate!.slice(0, 10),
      createdAt: 0,
      who: p.id,
      title: p.id === "self" ? "誕生" : `${p.name} 誕生`,
      tags: ["birthday"],
      people: [p.id],
    })),
  ...annual
    .filter((a) => /^\d{4}-/.test(a.date))
    .map((a) => ({ kind: "event" as const, id: `annual-${a.id}`, date: a.date, createdAt: 0, who: a.people[0] ?? "family", title: a.label, tags: ["annual"], people: a.people })),
];

export type Upcoming = {
  id: string;
  label: string;
  /** 次に来る日（YYYY-MM-DD） */
  date: string;
  daysLeft: number;
  /** 何歳になるか・何周年か（分かるとき） */
  count: number | null;
  kind: "birthday" | "annual";
  people: string[];
};

const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** 次の同じ月日（今日なら今日）。2/29 は平年なら 2/28 */
const nextOccurrence = (md: string, today: string): string => {
  const year = Number(today.slice(0, 4));
  const make = (y: number): string => {
    const [m, d] = md.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    return ymd(new Date(y, m - 1, Math.min(d, last)));
  };
  const thisYear = make(year);
  return thisYear >= today ? thisYear : make(year + 1);
};

const daysBetween = (from: string, to: string): number =>
  Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);

/** これから来る誕生日・毎年の日（今日から within 日以内、近い順） */
export const upcomingEvents = (people: Person[], annual: AnnualEvent[], today: string, within = 30): Upcoming[] => {
  const list: Upcoming[] = [];
  for (const p of people) {
    if (!p.birthDate || !/^\d{4}-\d{2}-\d{2}/.test(p.birthDate)) continue;
    const next = nextOccurrence(p.birthDate.slice(5, 10), today);
    list.push({
      id: `birthday-${p.id}`,
      label: p.id === "self" ? "自分の誕生日" : `${p.name}の誕生日`,
      date: next,
      daysLeft: daysBetween(today, next),
      count: Number(next.slice(0, 4)) - Number(p.birthDate.slice(0, 4)),
      kind: "birthday",
      people: [p.id],
    });
  }
  for (const a of annual) {
    const md = a.date.length === 10 ? a.date.slice(5) : a.date;
    const next = nextOccurrence(md, today);
    list.push({
      id: `annual-${a.id}`,
      label: a.label,
      date: next,
      daysLeft: daysBetween(today, next),
      count: a.date.length === 10 ? Number(next.slice(0, 4)) - Number(a.date.slice(0, 4)) : null,
      kind: "annual",
      people: a.people,
    });
  }
  return list.filter((u) => u.daysLeft <= within).sort((x, y) => x.daysLeft - y.daysLeft);
};
