// src/domain/people.ts — 人と関係性（2026-12-21）。人間図鑑アプリのバックアップから、人と関係だけを取り込み、以後は MYME で持つ。
// 図鑑を丸ごとは入れない（連絡先・メモ・ログ・写真は持ってこない）。名前・かな・呼び名・誕生日・区分・所属・自分との関係・人どうしの関係だけ。
// 日記に出てくる名前から人を見つけ、その人の小さなページ・日記の絞り込み・単語帳・AIへの説明に使う。

export type PersonCategory = "family" | "work" | "friend";
export const PERSON_CATEGORY_LABEL: Record<PersonCategory, string> = { family: "家族・親族", work: "仕事", friend: "友人・知人" };

export interface Person {
  id: string;
  name: string;
  kana?: string;
  /** 呼び名（日記ではこちらで書くことも多い） */
  nickname?: string;
  /** 下の名前（日記で「〇〇ちゃん」と書くとき用） */
  givenName?: string;
  /** 日記での別の呼び方（「桜ちゃん」「桜」など、自分で足す） */
  aliases?: string[];
  birthDate?: string;
  /** 生まれた年が分からない人の誕生日（MM-DD）。birthDate があるときは無い */
  birthMd?: string;
  /** 図鑑から入れた誕生日（年なしは --MM-DD）。MYME で直したかどうかを見分ける印 */
  birthFrom?: string;
  deathDate?: string;
  category: PersonCategory;
  /** 会社・学校など */
  org?: string;
  dept?: string;
  /** 入っているグループ（名前） */
  groups?: string[];
  /** 自分から見た関係（上司・同僚・妻・いとこ など。自分で書きかえられる） */
  relToMe?: string;
  /** ひと言（自分で足すメモ） */
  note?: string;
}

export type PeopleRelType = "parent" | "spouse" | "exspouse" | "sibling" | "boss" | "colleague" | "friend" | "introduced" | "other";

/** 人と人のつながり（向きのある種類は a → b：parent＝a は b の親、boss＝a は b の上司、introduced＝a が b を紹介した） */
export interface PeopleRelation {
  a: string;
  b: string;
  type: PeopleRelType;
  label?: string;
}

export interface PeopleBook {
  people: Person[];
  relations: PeopleRelation[];
  importedAt?: string;
  /** 同じ呼び方の人が何人かいるとき、日記ごとに選んだ人（「日記の id|呼び方」→ 人の id） */
  picks?: Record<string, string>;
}

export class PeopleImportError extends Error {}

const s = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const date = (v: unknown): string | undefined => {
  const x = s(v);
  return x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined;
};
const MD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** 図鑑の誕生日。年が分からない人は年に仮の数字（2000 など）が入っているので、月日だけにする */
const zukanBirth = (r: Record<string, unknown>): Pick<Person, "birthDate" | "birthMd"> => {
  const b = date(r.birthDate);
  if (!b) return {};
  return r.birthYearUnknown === true || Number(b.slice(0, 4)) <= 1000 ? { birthMd: b.slice(5) } : { birthDate: b };
};
const REL_TYPES: PeopleRelType[] = ["parent", "spouse", "exspouse", "sibling", "boss", "colleague", "friend", "introduced", "other"];
const toCategory = (raw: unknown): PersonCategory => (raw === "work" ? "work" : raw === "family" || raw === "relative" ? "family" : "friend");

/** 自分から見た関係の言葉（関係の向きから） */
export const relLabel = (rel: PeopleRelation, viewerId: string): string => {
  const isA = rel.a === viewerId;
  switch (rel.type) {
    case "parent":
      return isA ? "子" : "親";
    case "spouse":
      return "配偶者";
    case "exspouse":
      return "元配偶者";
    case "sibling":
      return "兄弟姉妹";
    case "boss":
      return isA ? "部下" : "上司";
    case "colleague":
      return "同僚";
    case "friend":
      return "友人";
    case "introduced":
      return isA ? "紹介した相手" : "紹介してくれた人";
    default:
      return rel.label ?? "関係あり";
  }
};

export const normalizePerson = (raw: unknown): Person | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = s(r.id);
  const name = s(r.name);
  if (!id || !name) return null;
  const p: Person = { id, name, category: toCategory(r.category) };
  for (const k of ["kana", "nickname", "givenName", "org", "dept", "relToMe", "note"] as const) {
    const v = s(r[k]);
    if (v) p[k] = v.slice(0, k === "note" ? 300 : 60);
  }
  const b = date(r.birthDate);
  if (b) p.birthDate = b;
  const md = s(r.birthMd);
  if (!b && md && MD.test(md)) p.birthMd = md;
  const from = s(r.birthFrom);
  if (from) p.birthFrom = from;
  const d = date(r.deathDate);
  if (d) p.deathDate = d;
  if (Array.isArray(r.aliases)) {
    const a = r.aliases.map(s).filter((x): x is string => !!x);
    if (a.length) p.aliases = [...new Set(a)].slice(0, 10);
  }
  if (Array.isArray(r.groups)) {
    const g = r.groups.map(s).filter((x): x is string => !!x);
    if (g.length) p.groups = g.slice(0, 10);
  }
  return p;
};

export const normalizePeopleBook = (raw: unknown): PeopleBook => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const people = (Array.isArray(r.people) ? r.people : []).map(normalizePerson).filter((p): p is Person => p !== null);
  const ids = new Set(people.map((p) => p.id));
  const relations = (Array.isArray(r.relations) ? (r.relations as Array<Record<string, unknown>>) : [])
    .map((x) => ({ a: s(x?.a) ?? "", b: s(x?.b) ?? "", type: (REL_TYPES.includes(x?.type as PeopleRelType) ? x.type : "other") as PeopleRelType, ...(s(x?.label) ? { label: s(x?.label) } : {}) }))
    .filter((x) => ids.has(x.a) && ids.has(x.b));
  const picks: Record<string, string> = {};
  for (const [k, v] of Object.entries((r.picks && typeof r.picks === "object" ? r.picks : {}) as Record<string, unknown>)) if (typeof v === "string" && ids.has(v)) picks[k] = v;
  return { people, relations, ...(s(r.importedAt) ? { importedAt: s(r.importedAt) } : {}), ...(Object.keys(picks).length ? { picks } : {}) };
};

/**
 * 人間図鑑のバックアップ（ドライブの ningen-zukan-data.json か、設定の「書き出し」のファイル）を読む。
 * 消した人・関係は入れない。「自分」は人には入れず、自分との関係（relToMe）を作るのに使う。
 */
export const parseZukanBackup = (text: string): PeopleBook => {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new PeopleImportError("JSON として読めなかった");
  }
  if (!Array.isArray(data.persons)) throw new PeopleImportError("人間図鑑のデータではないみたい（persons がない）");
  const groupName = new Map<string, string>();
  for (const g of Array.isArray(data.groups) ? (data.groups as Array<Record<string, unknown>>) : []) {
    const id = s(g?.id);
    const name = s(g?.name);
    if (id && name && g.deleted !== true) groupName.set(id, name);
  }
  const raws = (data.persons as Array<Record<string, unknown>>).filter((p) => p && p.deleted !== true);
  const self = raws.find((p) => p.isSelf === true || p.id === "me");
  const selfId = s(self?.id) ?? "me";
  const rels = (Array.isArray(data.relations) ? (data.relations as Array<Record<string, unknown>>) : [])
    .filter((x) => x && x.deleted !== true)
    .map((x) => ({ a: s(x.a) ?? "", b: s(x.b) ?? "", type: (REL_TYPES.includes(x.type as PeopleRelType) ? x.type : "other") as PeopleRelType, label: s(x.label), labelBy: s(x.labelBy) }));

  const people: Person[] = [];
  for (const r of raws) {
    const id = s(r.id);
    if (!id || id === selfId) continue;
    const name = s(r.name) ?? [s(r.familyName), s(r.givenName)].filter(Boolean).join(" ");
    if (!name) continue;
    const toMe = rels.find((x) => (x.a === selfId && x.b === id) || (x.b === selfId && x.a === id));
    const p = normalizePerson({
      id,
      name,
      kana: s(r.kana) ?? ([s(r.familyKana), s(r.givenKana)].filter(Boolean).join(" ") || undefined),
      nickname: s(r.nickname),
      givenName: s(r.givenName),
      ...zukanBirth(r),
      deathDate: r.deathDate,
      category: r.category,
      org: s(r.org),
      dept: s(r.dept),
      groups: (Array.isArray(r.groups) ? r.groups : []).map((g) => groupName.get(String(g))).filter(Boolean),
      relToMe: toMe ? (toMe.label && toMe.labelBy === selfId ? toMe.label : relLabel(toMe, selfId)) : undefined,
    });
    if (p) people.push(p);
  }
  const ids = new Set(people.map((p) => p.id));
  const relations: PeopleRelation[] = rels
    .filter((x) => ids.has(x.a) && ids.has(x.b))
    .map((x) => ({ a: x.a, b: x.b, type: x.type, ...(x.label ? { label: x.label } : {}) }));
  return { people, relations };
};

/** 誕生日の月日と、分かれば生まれた年 */
export const birthdayOf = (p: Pick<Person, "birthDate" | "birthMd">): { md: string; year: number | null } | null => {
  const b = date(p.birthDate);
  if (b) return { md: b.slice(5), year: Number(b.slice(0, 4)) };
  return p.birthMd && MD.test(p.birthMd) ? { md: p.birthMd, year: null } : null;
};

/** 日記で探すときの呼び方（名前・呼び名・下の名前・別の呼び方。2文字以上） */
export const namesOf = (p: Person): string[] => {
  // 1文字の下の名前（「桜」）は、ふつうの言葉とまちがえやすいので「桜ちゃん・桜くん・桜さん」だけ拾う。自分で足した別の呼び方は1文字でも拾う
  const given = p.givenName && p.givenName.length === 1 ? ["ちゃん", "くん", "さん"].map((x) => p.givenName + x) : [p.givenName];
  return [
    ...new Set([
      ...[p.name, p.name.replace(/\s+/g, ""), p.nickname, ...given].filter((x): x is string => !!x && x.length >= 2),
      ...(p.aliases ?? []).filter((x) => x.length >= 1),
    ]),
  ];
};

export interface PersonHit {
  start: number;
  end: number;
  /** 日記に書いてある呼び方 */
  name: string;
  /** その呼び方の人（同じ呼び方の人が何人かいれば全員。選んであればその人だけ） */
  persons: Person[];
}

/** 文の中に出てくる人（長い呼び方を先に。出てくる場所つき）。entryId と picks があれば、選んだ人にしぼる */
export const findPeople = (text: string, people: Person[], entryId?: string, picks: Record<string, string> = {}): PersonHit[] => {
  const byName = new Map<string, Person[]>();
  for (const p of people) for (const n of namesOf(p)) byName.set(n, [...(byName.get(n) ?? []).filter((x) => x.id !== p.id), p]);
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  const hits: PersonHit[] = [];
  const taken = new Array<boolean>(text.length).fill(false);
  for (const n of names) {
    let i = text.indexOf(n);
    while (i >= 0) {
      if (!taken.slice(i, i + n.length).some(Boolean)) {
        const all = byName.get(n) ?? [];
        const picked = entryId ? all.find((p) => p.id === picks[`${entryId}|${n}`]) : undefined;
        hits.push({ start: i, end: i + n.length, name: n, persons: picked ? [picked] : all });
        for (let k = i; k < i + n.length; k++) taken[k] = true;
      }
      i = text.indexOf(n, i + n.length);
    }
  }
  return hits.sort((a, b) => a.start - b.start);
};

/** その人が出てくる日記（新しい順。同じ呼び方の人がいて別の人を選んだ日記は除く） */
export const entriesWith = <E extends { id: string; date: string; text: string }>(person: Person, entries: E[], people: Person[], picks: Record<string, string> = {}): E[] =>
  entries
    .filter((e) => namesOf(person).some((n) => e.text.includes(n)))
    .filter((e) => findPeople(e.text, people, e.id, picks).some((h) => h.persons.some((p) => p.id === person.id)))
    .sort((a, b) => b.date.localeCompare(a.date));

/** その人のひと言の説明（「仕事・上司・〇〇株式会社」など） */
export const personLine = (p: Person): string => {
  const label = PERSON_CATEGORY_LABEL[p.category];
  const rel = p.relToMe && label.split("・").includes(p.relToMe) ? undefined : p.relToMe; // 「友人・知人・友人」とならないように
  return [label, rel, [p.org, p.dept].filter(Boolean).join(" ") || undefined].filter(Boolean).join("・");
};

/** 単語帳に渡す形（「名前（かな）：説明」） */
export const peopleWords = (people: Person[]): string[] =>
  people.flatMap((p) => {
    const reading = p.kana?.replace(/\s+/g, "");
    const head = reading && reading !== p.name ? `${p.name}（${reading}）` : p.name;
    const out = [`${head}：${personLine(p)}`];
    if (p.nickname) out.push(`${p.nickname}：${p.name}の呼び名`);
    return out;
  });

/** AIに渡す「出てくる人」の説明（日記に出てくる人だけにしぼれる） */
export const peopleContext = (people: Person[], only?: Set<string>): string =>
  people
    .filter((p) => !only || only.has(p.id))
    .map((p) => `${p.name}${p.nickname ? `（${p.nickname}）` : ""}：${personLine(p)}`)
    .join("\n");

/** 人どうしの関係（その人から見て） */
export const relationsOf = (id: string, book: PeopleBook): Array<{ person: Person; label: string }> => {
  const byId = new Map(book.people.map((p) => [p.id, p]));
  return book.relations
    .filter((r) => r.a === id || r.b === id)
    .map((r) => ({ person: byId.get(r.a === id ? r.b : r.a), label: relLabel(r, id) }))
    .filter((x): x is { person: Person; label: string } => !!x.person);
};

/** 誕生日を比べるための形（年が分からなければ --MM-DD） */
const birthKey = (p: Person): string | undefined => p.birthDate ?? (p.birthMd ? `--${p.birthMd}` : undefined);

/** 取り込んだ人の誕生日を入れる。MYME で直した・消した誕生日はそのまま。触っていなければ、図鑑で直した分についていく */
const mergeBirth = (cur: Person, add: Person): Pick<Person, "birthDate" | "birthMd" | "birthFrom"> => {
  const [now, next] = [birthKey(cur), birthKey(add)];
  const untouched = now === undefined ? cur.birthFrom === undefined : now === cur.birthFrom || now === next;
  return next && untouched ? { birthDate: add.birthDate, birthMd: add.birthMd, birthFrom: next } : { birthDate: cur.birthDate, birthMd: cur.birthMd, birthFrom: cur.birthFrom };
};

/** 空の項目を外す */
const clean = (p: Person): Person => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== "")) as unknown as Person;

/** 今の book に取り込んだ book を足す（同じ人・同じ名前は1人にまとめ、取り込んだ方の空でない項目で埋める。自分で書いた関係・メモは残す） */
export const mergePeople = (cur: PeopleBook, add: PeopleBook): PeopleBook => {
  const flat = (p: Person): string => p.name.replace(/\s+/g, "");
  const at = new Map(cur.people.map((p, i) => [p.id, i]));
  const known = new Set(add.people.filter((p) => at.has(p.id)).map((p) => p.id)); // 前に取り込んだ人は id で分かる（同じ名前の別の人とまぜない）
  const byName = new Map(cur.people.flatMap((p, i) => (known.has(p.id) ? [] : [[flat(p), i] as const])));
  const idMap = new Map<string, string>();
  const people = [...cur.people];
  for (const p of add.people) {
    const i = at.get(p.id) ?? byName.get(flat(p));
    if (i !== undefined) {
      const same = people[i];
      if (!at.has(p.id)) byName.delete(flat(p));
      idMap.set(p.id, same.id);
      people[i] = clean({ ...p, ...clean(same), id: same.id, ...mergeBirth(same, p) });
    } else {
      idMap.set(p.id, p.id);
      people.push(clean({ ...p, birthFrom: birthKey(p) }));
    }
  }
  const key = (r: PeopleRelation): string => `${r.a}|${r.b}|${r.type}`;
  const seen = new Set(cur.relations.map(key));
  const relations = [...cur.relations];
  for (const r of add.relations) {
    const m = { ...r, a: idMap.get(r.a) ?? r.a, b: idMap.get(r.b) ?? r.b };
    if (!seen.has(key(m))) {
      seen.add(key(m));
      relations.push(m);
    }
  }
  return { people, relations };
};
