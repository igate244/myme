import { test } from "node:test";
import assert from "node:assert/strict";
import { nextBirthdays } from "../src/domain/birthdays.ts";
import { mergePeople, normalizePeopleBook, parseZukanBackup, type PeopleBook, type Person } from "../src/domain/people.ts";

const zukan = (persons: Array<Record<string, unknown>>): PeopleBook => parseZukanBackup(JSON.stringify({ persons: [{ id: "me", name: "自分", isSelf: true, birthDate: "1990-01-01" }, ...persons], relations: [] }));
const save = (b: PeopleBook): PeopleBook => normalizePeopleBook(JSON.parse(JSON.stringify(b)));
const EMPTY: PeopleBook = { people: [], relations: [] };
const p = (id: string, name: string, x: Partial<Person> = {}): Person => ({ id, name, category: "friend", ...x });

test("近い順。年をまたぐ・今日・2/29・年が分からない・亡くなった人・自分", () => {
  const book = zukan([
    { id: "a", name: "山田 太郎", birthDate: "1991-01-03", category: "work" },
    { id: "b", name: "佐藤 次郎", birthDate: "2000-12-27", birthYearUnknown: true },
    { id: "c", name: "鈴木 三郎", birthDate: "1988-02-29" },
    { id: "d", name: "高橋 四郎", birthDate: "1950-12-28", deathDate: "2020-01-01" },
    { id: "e", name: "田中 五郎", birthDate: "1000-12-30" },
    { id: "f", name: "伊藤 六郎" },
    { id: "g", name: "渡辺 七郎", birthDate: "1995-12-26" },
  ]);
  const rows = nextBirthdays([], save(book).people, "2026-12-27");
  assert.deepEqual(
    rows.map((r) => [r.name, r.date, r.daysLeft, r.turns]),
    [
      ["佐藤 次郎", "2026-12-27", 0, null],
      ["田中 五郎", "2026-12-30", 3, null],
      ["山田 太郎", "2027-01-03", 7, 36],
      ["鈴木 三郎", "2027-02-28", 63, 39],
      ["渡辺 七郎", "2027-12-26", 364, 32],
    ],
  );
  assert.equal(nextBirthdays([], book.people, "2028-01-10").find((r) => r.name === "鈴木 三郎")?.date, "2028-02-29");
});

test("家族と図鑑の重なりは1つに。同じ名前の別の人・ふたごはまとめない", () => {
  const family = [
    { id: "c1", name: "花子", birthDate: "2018-05-10" },
    { id: "c2", name: "ばあば" },
    { id: "c3", name: "たろちゃん", birthDate: "2020-07-07" },
    { id: "c4", name: "じいじ", birthDate: "1940-03-03" },
  ];
  const people = [
    p("1", "山田 花子", { givenName: "花子", birthDate: "2018-05-10", category: "family" }),
    p("2", "鈴木 花子", { givenName: "花子", birthDate: "1992-06-01" }),
    p("3", "山田 梅", { nickname: "ばあば", birthMd: "04-04", category: "family" }),
    p("4", "山田 太郎", { birthDate: "2020-07-07", category: "family" }),
    p("5", "山田 次郎", { birthDate: "2020-07-07", category: "family" }),
    p("6", "山田 松", { nickname: "じいじ", birthDate: "1940-03-03", deathDate: "2024-01-01", category: "family" }),
  ];
  const rows = nextBirthdays(family, people, "2026-01-01");
  assert.deepEqual(
    rows.map((r) => [r.name, r.personId]),
    [
      ["ばあば", "3"],
      ["花子", "1"],
      ["鈴木 花子", "2"],
      ["たろちゃん", "4"],
      ["山田 次郎", "5"],
    ],
  );
});

test("取り込み直し：前に抜けた誕生日が埋まる。MYMEで直した・消した分は残り、触っていなければ図鑑についていく", () => {
  const old: PeopleBook = { people: [p("a", "山田 太郎", { note: "自分のメモ" }), p("b", "佐藤 次郎", { birthDate: "1980-01-01" }), p("x", "鈴木 三郎")], relations: [] };
  const first = save(
    mergePeople(
      old,
      zukan([
        { id: "a", name: "山田 太郎", birthDate: "2000-05-03", birthYearUnknown: true },
        { id: "b", name: "佐藤 次郎", birthDate: "1981-01-01" },
        { id: "c", name: "鈴木 三郎", birthDate: "1970-02-02" },
      ]),
    ),
  );
  assert.deepEqual(
    first.people.map((x) => [x.id, x.birthDate, x.birthMd, x.note]),
    [
      ["a", undefined, "05-03", "自分のメモ"],
      ["b", "1980-01-01", undefined, undefined],
      ["x", "1970-02-02", undefined, undefined],
    ],
  );
  // 図鑑で年が分かった・日を直した → ついていく
  const second = save(mergePeople(first, zukan([{ id: "a", name: "山田 太郎", birthDate: "1991-05-04" }])));
  assert.deepEqual([second.people[0].birthDate, second.people[0].birthMd], ["1991-05-04", undefined]);
  // MYME で消した → 戻さない
  const cleared = { ...second, people: second.people.map((x) => (x.id === "a" ? { ...x, birthDate: undefined } : x)) };
  assert.equal(save(mergePeople(save(cleared), zukan([{ id: "a", name: "山田 太郎", birthDate: "1991-05-04" }]))).people[0].birthDate, undefined);
});

test("取り込み：同じ名前の2人は別のまま。名前を直しても増えない", () => {
  const two = [
    { id: "a", name: "田中 桜", birthDate: "1990-01-01" },
    { id: "b", name: "田中 桜", birthDate: "1995-02-02" },
  ];
  const once = save(mergePeople(EMPTY, zukan(two)));
  const again = save(mergePeople(once, zukan([two[0], { ...two[1], name: "山田 桜" }])));
  assert.deepEqual(
    again.people.map((x) => [x.id, x.birthDate]),
    [
      ["a", "1990-01-01"],
      ["b", "1995-02-02"],
    ],
  );
});
