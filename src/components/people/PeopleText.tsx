// src/components/people/PeopleText.tsx — 日記の文の中の人の名前を押せるようにする（2026-12-21）
// 同じ呼び方の人が何人かいるときは、押すと「どっちの〇〇？」が出る（選ぶとその日記はその人で覚える）。
import React, { useMemo } from "react";
import { findPeople } from "../../domain/people";
import { ACCENT } from "../uiStyles";
import { openPerson, usePeople } from "./usePeople";

const PeopleText: React.FC<{ text: string; entryId: string }> = ({ text, entryId }) => {
  const { book } = usePeople();
  const hits = useMemo(() => (book.people.length ? findPeople(text, book.people, entryId, book.picks) : []), [text, entryId, book]);
  if (hits.length === 0) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let at = 0;
  hits.forEach((h, i) => {
    if (h.start > at) out.push(text.slice(at, h.start));
    out.push(
      <button
        key={i}
        type="button"
        onClick={() => openPerson(h.persons.length === 1 ? { kind: "person", id: h.persons[0].id } : { kind: "choose", ids: h.persons.map((p) => p.id), name: h.name, entryId })}
        style={{ background: "transparent", border: "none", padding: 0, margin: 0, font: "inherit", lineHeight: "inherit", color: "inherit", textDecoration: `underline dotted ${ACCENT}`, textUnderlineOffset: 4, cursor: "pointer" }}
      >
        {text.slice(h.start, h.end)}
      </button>,
    );
    at = h.end;
  });
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
};

export default PeopleText;
