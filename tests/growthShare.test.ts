// 成長を共有する家族の一覧
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { NO_SHARE, addPerson, mailKey, mailProblem, normalizeGrowthShare, normalizeWorkWord, removePerson, sharedWith } from "../src/domain/growthShare.ts";
import { SETTING_SECTIONS, exportFrom } from "../src/domain/backup.ts";

const server = createRequire(import.meta.url)("../functions/family.js") as { mailKey: (m: string) => string };

test("アドレスのそろえ方は、サーバーと同じ", () => {
  for (const m of ["Yu.Ki@gmail.com", "yuki@googlemail.com", " A.B@example.com ", "", "@", "a@b@c.com", "x", "yu.ki+a@gmail.com"]) assert.equal(mailKey(m), server.mailKey(m), m);
  assert.equal(mailKey("Yu.Ki@gmail.com"), mailKey("yuki@googlemail.com"));
  assert.notEqual(mailKey("a.b@example.com"), mailKey("ab@example.com"));
});

test("足す・外す・また足す：同じ人は同じ id のまま。まちがったアドレスと二重は断る", () => {
  let s = addPerson(NO_SHARE, { id: "1", name: " ゆき ", email: "Yu.Ki@gmail.com", now: 5 });
  assert.deepEqual(sharedWith(s), [{ id: "1", name: "ゆき", email: "Yu.Ki@gmail.com", addedAt: 5 }]);
  assert.equal(addPerson(s, { id: "2", name: "べつ", email: "yuki@gmail.com", now: 6 }), s);
  assert.ok(mailProblem(s, "yuki@gmail.com", null)?.includes("もう共有"));
  for (const bad of ["", "yuki", "yuki@", "yuki@example", "yu ki@example.com", "a@b@example.com", "ゆき@example.com"]) assert.ok(mailProblem(s, bad, null), bad);
  assert.ok(mailProblem(s, "me@example.com", "Me@example.com")?.includes("自分"));
  assert.equal(mailProblem(s, "new@example.com", "me@example.com"), null);
  s = removePerson(s, "1", 9);
  assert.equal(sharedWith(s).length, 0);
  assert.equal(normalizeGrowthShare(JSON.parse(JSON.stringify(s))).people[0].removedAt, 9);
  s = addPerson(s, { id: "3", name: "ゆきちゃん", email: "yuki@gmail.com", now: 10 });
  assert.deepEqual(s.people, [{ id: "1", name: "ゆきちゃん", email: "yuki@gmail.com", addedAt: 10 }]);
});

test("こわれた一覧は、だれとも共有していないのと同じ。書き出しにアドレスは入らない", () => {
  for (const raw of [null, "x", [], { people: "x" }, { people: [null, { id: "a" }, { email: "a@example.com" }] }]) assert.deepEqual(sharedWith(normalizeGrowthShare(raw)), []);
  assert.ok(!SETTING_SECTIONS.some((s) => /growthShare/.test(s.setting)));
  const out = exportFrom(new Map([["settings", new Map([["growthShare", { value: { people: [{ id: "1", email: "yuki@example.com" }] } }]])], ["workWords", new Map([["k", { id: "k", workId: "w", text: "すてき", createdAt: 1 }]])]]) as never);
  assert.ok(!JSON.stringify(out).includes("yuki@example.com") && JSON.stringify(out).includes("すてき"));
  assert.equal(normalizeWorkWord({ id: "k", workId: "w", text: " " }), null);
});
