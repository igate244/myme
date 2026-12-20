import { test } from "node:test";
import assert from "node:assert/strict";
import { parseZukanBackup, findPeople, entriesWith, mergePeople, peopleWords, normalizePeopleBook, PeopleImportError } from "../src/domain/people.ts";

const backup = JSON.stringify({
  app: "ningen-zukan",
  version: 1,
  persons: [
    { id: "me", name: "自分", isSelf: true, category: "family" },
    { id: "p1", name: "山田 花子", familyName: "山田", givenName: "花子", kana: "やまだ はなこ", category: "work", org: "A社", groups: ["g1"], phone: "000", note: "秘密" },
    { id: "p2", name: "鈴木 楓", givenName: "楓", nickname: "楓ちゃん", category: "friend" },
    { id: "p3", name: "田中 楓", givenName: "楓", category: "work" },
    { id: "p4", name: "消した人", category: "friend", deleted: true },
  ],
  relations: [
    { id: "r1", a: "p1", b: "me", type: "boss" },
    { id: "r2", a: "p2", b: "p3", type: "friend" },
    { id: "r3", a: "me", b: "p4", type: "friend" },
  ],
  groups: [{ id: "g1", name: "設計チーム" }],
});

test("人間図鑑のバックアップ：人と関係だけ。自分・消した人は入れない。連絡先やメモは持ってこない", () => {
  const b = parseZukanBackup(backup);
  assert.deepEqual(b.people.map((p) => p.id), ["p1", "p2", "p3"]);
  const hanako = b.people[0];
  assert.equal(hanako.relToMe, "上司");
  assert.deepEqual(hanako.groups, ["設計チーム"]);
  assert.equal((hanako as unknown as Record<string, unknown>).phone, undefined);
  assert.equal(hanako.note, undefined);
  assert.equal(b.relations.length, 1);
  assert.throws(() => parseZukanBackup("{}"), PeopleImportError);
});

test("日記の名前：呼び方で見つける。同じ呼び方が2人なら両方、選んだらその人", () => {
  const b = parseZukanBackup(backup);
  const hits = findPeople("今日は山田花子さんと楓ちゃんと楓さんに会った。紅葉の楓", b.people);
  assert.deepEqual(hits.map((h) => h.name), ["山田花子", "楓ちゃん", "楓さん"]);
  assert.equal(hits[1].persons.length, 2); // 楓ちゃん：呼び名の鈴木さんと、下の名前の田中さん
  assert.equal(hits[2].persons.length, 2);
  const picked = findPeople("楓さんに会った", b.people, "e1", { "e1|楓さん": "p3" });
  assert.deepEqual(picked[0].persons.map((p) => p.id), ["p3"]);
  const entries = [{ id: "e1", date: "2026-01-01", text: "楓さんに会った" }, { id: "e2", date: "2026-02-01", text: "鈴木楓" }];
  assert.deepEqual(entriesWith(b.people[1], entries, b.people, { "e1|楓さん": "p3" }).map((e) => e.id), ["e2"]);
  // 自分で足した別の呼び方は1文字でも
  assert.equal(findPeople("楓と", [{ ...b.people[1], aliases: ["楓"] }]).length, 1);
});

test("取り込み直し：同じ名前はまとめ、自分で書いた関係は残す。単語帳の形", () => {
  const b = parseZukanBackup(backup);
  const mine = { people: [{ ...b.people[0], id: "x", relToMe: "前の上司" }], relations: [] };
  const m = mergePeople(mine, b);
  assert.equal(m.people.length, 3);
  assert.equal(m.people[0].relToMe, "前の上司");
  assert.equal(m.people[0].org, "A社");
  assert.ok(peopleWords(b.people)[0].startsWith("山田 花子（やまだはなこ）：仕事・上司・A社"));
  assert.equal(normalizePeopleBook(JSON.parse(JSON.stringify(m))).people.length, 3);
});
