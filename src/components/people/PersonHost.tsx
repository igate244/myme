// src/components/people/PersonHost.tsx — 人のページ・「どっちの〇〇？」・人の一覧（App に1つ置く。2026-12-21）
// タブは増やさない。日記の名前・日記の「人」ボタンから開く。
import React, { useEffect, useMemo, useState } from "react";
import { birthdayOf, entriesWith, namesOf, PERSON_CATEGORY_LABEL, personLine, relationsOf, type Person, type PersonCategory } from "../../domain/people";
import { useBackClose } from "../../hooks/useBackClose";
import { setHibiDate, type OpenFn } from "../../navigation";
import { useDiary } from "../hibi/useDiary";
import { newId } from "../../utils/id";
import { BG_COLOR, chipStyle, inputStyle, textareaStyle, primaryButtonStyle, secondaryButtonStyle, modalOverlayStyle, modalContentStyle, LINE, TEXT_MAIN, TEXT_SUB, TEXT_MUTED, ACCENT, DANGER_COLOR } from "../uiStyles";
import { closeSearch } from "../search/openSearch";
import { onPersonOpen, openPerson, usePeople, type PersonOpen } from "./usePeople";

const CATS: PersonCategory[] = ["family", "work", "friend"];
const page: React.CSSProperties = { position: "fixed", inset: 0, zIndex: 1100, background: BG_COLOR, display: "flex", flexDirection: "column" };
const head: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, padding: "calc(10px + env(safe-area-inset-top)) 14px 10px", borderBottom: `1px solid ${LINE}` };
const body: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: "auto", padding: "14px 14px 32px", maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 12 };
const label: React.CSSProperties = { fontSize: "0.72rem", color: TEXT_MUTED };

/** 画面はその場で変わる。保存できなかったときだけ知らせる（中身は元に戻る） */
const report = (work: Promise<void>): void =>
  void work.catch((e: unknown) => {
    console.error(e);
    window.alert("保存できなかった。電波のいい所でもう一度やってみて");
  });

const age = (birth: string, today: Date): number => {
  const [y, m, d] = birth.split("-").map(Number);
  return today.getFullYear() - y - (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d) ? 1 : 0);
};

const mdText = (md: string): string => `${Number(md.slice(0, 2))}月${Number(md.slice(3, 5))}日`;

/** 人のページ：関係・誕生日・その人が出てくる日記。項目は押して直せる */
const PersonPage: React.FC<{ id: string; onClose: () => void; onJump: (date: string) => void }> = ({ id, onClose, onJump }) => {
  useBackClose(true, onClose);
  const { book, change } = usePeople();
  const diary = useDiary();
  const person = book.people.find((p) => p.id === id);
  const [edit, setEdit] = useState<Person | null>(null);
  const [aliases, setAliases] = useState("");
  const shown = useMemo(() => (person && diary.loaded ? entriesWith(person, diary.entries, book.people, book.picks) : []), [person, diary.loaded, diary.entries, book]);
  if (!person) return null;
  const rels = relationsOf(person.id, book);
  const birthday = birthdayOf(person);
  const startEdit = (): void => {
    setEdit(person);
    setAliases((person.aliases ?? []).join("、"));
  };
  const saveEdit = (): void => {
    if (!edit || !edit.name.trim()) return;
    const a = aliases
      .split(/[、,，\s]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const next: Person = { ...edit, name: edit.name.trim(), ...(a.length ? { aliases: a } : { aliases: undefined }) };
    report(change((cur) => ({ ...cur, people: cur.people.map((p) => (p.id === next.id ? next : p)) })));
    setEdit(null);
  };
  const remove = (): void => {
    if (!window.confirm(`${person.name}を消す？（日記はそのまま）`)) return;
    report(change((cur) => ({ ...cur, people: cur.people.filter((p) => p.id !== id), relations: cur.relations.filter((r) => r.a !== id && r.b !== id) })));
    onClose();
  };
  const field = (k: "kana" | "relToMe" | "org" | "dept" | "nickname" | "birthDate", ph: string, type = "text") => (
    <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={label}>{ph}</span>
      <input type={type} value={edit?.[k] ?? ""} onChange={(e) => edit && setEdit({ ...edit, [k]: e.target.value || undefined })} style={{ ...inputStyle, fontSize: "0.9rem" }} />
    </label>
  );
  return (
    <div style={page}>
      <div style={head}>
        <button type="button" onClick={onClose} aria-label="閉じる" style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.2rem", padding: "4px 8px" }}>
          ✕
        </button>
        <span style={{ flex: 1, fontSize: "1.05rem", fontWeight: 700, color: TEXT_MAIN }}>{person.name}</span>
        {!edit && (
          <button type="button" onClick={startEdit} style={{ ...secondaryButtonStyle, padding: "5px 12px", fontSize: "0.8rem" }}>
            直す
          </button>
        )}
      </div>
      <div style={body}>
        {edit ? (
          <>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>名前</span>
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} style={{ ...inputStyle, fontSize: "0.9rem" }} />
            </label>
            {field("kana", "よみ")}
            <div style={{ display: "flex", gap: 6 }}>
              {CATS.map((c) => (
                <button key={c} type="button" onClick={() => setEdit({ ...edit, category: c })} style={{ ...chipStyle(edit.category === c), flex: 1 }}>
                  {PERSON_CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
            {field("relToMe", "自分との関係（上司・いとこ・ママ友 など）")}
            {field("org", "会社・学校など")}
            {field("dept", "部署・クラスなど")}
            {field("nickname", "呼び名")}
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>日記での別の呼び方（「、」で区切る。1文字でもいい）</span>
              <input value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="例：さくらちゃん、桜" style={{ ...inputStyle, fontSize: "0.9rem" }} />
            </label>
            {field("birthDate", "誕生日", "date")}
            {edit.birthMd && !edit.birthDate && (
              <span style={{ fontSize: "0.8rem", color: TEXT_SUB, marginTop: -4 }}>
                今は {mdText(edit.birthMd)}（生まれた年は分からない）
                <button type="button" onClick={() => setEdit({ ...edit, birthMd: undefined })} style={{ background: "transparent", border: "none", color: TEXT_MUTED, fontSize: "0.78rem", padding: "6px 8px" }}>
                  消す
                </button>
              </span>
            )}
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>ひと言メモ</span>
              <textarea value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value || undefined })} rows={2} style={{ ...textareaStyle, minHeight: 56, fontSize: "0.9rem" }} />
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => setEdit(null)} style={{ ...secondaryButtonStyle, flex: 1 }}>
                やめる
              </button>
              <button type="button" onClick={saveEdit} style={{ ...primaryButtonStyle, flex: 2 }}>
                保存
              </button>
            </div>
            <button type="button" onClick={remove} style={{ background: "transparent", border: "none", color: DANGER_COLOR, fontSize: "0.8rem", alignSelf: "flex-start", padding: 0 }}>
              この人を消す
            </button>
          </>
        ) : (
          <>
            <span style={{ fontSize: "0.9rem", color: ACCENT }}>{personLine(person)}</span>
            {person.kana && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, marginTop: -8 }}>{person.kana}</span>}
            {birthday && (
              <span style={{ fontSize: "0.86rem", color: TEXT_SUB }}>
                🎂 {mdText(birthday.md)}{person.birthDate && !person.deathDate ? `（${age(person.birthDate, new Date())}歳）` : ""}
              </span>
            )}
            {person.groups && person.groups.length > 0 && <span style={{ fontSize: "0.82rem", color: TEXT_SUB }}>グループ：{person.groups.join("・")}</span>}
            <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>日記で拾う呼び方：{namesOf(person).join("・")}</span>
            {person.note && <span style={{ fontSize: "0.86rem", color: TEXT_SUB, lineHeight: 1.7 }}>{person.note}</span>}
            {rels.length > 0 && (
              <div>
                <span style={{ ...label, display: "block", marginBottom: 4 }}>つながり</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {rels.map((r) => (
                    <button key={r.person.id + r.label} type="button" onClick={() => openPerson({ kind: "person", id: r.person.id })} style={{ ...chipStyle(false), fontSize: "0.78rem" }}>
                      {r.person.name}（{r.label}）
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <span style={{ ...label, display: "block", marginBottom: 6 }}>出てくる日記 {diary.loaded ? `${shown.length}件` : "（読み込み中）"}</span>
              {shown.slice(0, 60).map((e) => {
                const n = namesOf(person).find((x) => e.text.includes(x)) ?? person.name;
                const i = e.text.indexOf(n);
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onJump(e.date)}
                    style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${LINE}`, padding: "8px 0", color: TEXT_MAIN }}
                  >
                    <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{e.date.replaceAll("-", "/")}</span>
                    <span style={{ display: "block", fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.6 }}>…{e.text.replace(/\s+/g, " ").slice(Math.max(0, i - 30), i + n.length + 40)}…</span>
                  </button>
                );
              })}
              {shown.length > 60 && <span style={label}>ほか {shown.length - 60}件</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/** 同じ呼び方の人が何人かいるとき：選ぶとその日記はその人で覚える */
const ChooseSheet: React.FC<{ ids: string[]; name: string; entryId: string; onClose: () => void; onPicked: (id: string) => void }> = ({ ids, name, entryId, onClose, onPicked }) => {
  useBackClose(true, onClose);
  const { book, change } = usePeople();
  return (
    <div style={{ ...modalOverlayStyle, zIndex: 1100 }} onClick={onClose}>
      <div style={{ ...modalContentStyle, display: "flex", flexDirection: "column", gap: 10 }} onClick={(e) => e.stopPropagation()}>
        <span style={{ fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN }}>どっちの「{name}」？</span>
        <span style={{ fontSize: "0.75rem", color: TEXT_MUTED }}>選ぶと、この日記はその人で覚える</span>
        {ids.map((id) => {
          const p = book.people.find((x) => x.id === id);
          if (!p) return null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                report(change((cur) => ({ ...cur, picks: { ...(cur.picks ?? {}), [`${entryId}|${name}`]: id } })));
                onPicked(id);
              }}
              style={{ ...secondaryButtonStyle, textAlign: "left", display: "flex", flexDirection: "column", gap: 2 }}
            >
              <span style={{ fontSize: "0.92rem", color: TEXT_MAIN }}>{p.name}</span>
              <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>{personLine(p)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** 人の一覧（日記の「人」から） */
const PeopleList: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useBackClose(true, onClose);
  const { book, loaded, change } = usePeople();
  const [cat, setCat] = useState<PersonCategory | null>(null);
  const [q, setQ] = useState("");
  const list = book.people
    .filter((p) => !cat || p.category === cat)
    .filter((p) => !q.trim() || [p.name, p.kana, p.nickname, p.org, p.relToMe, ...(p.aliases ?? [])].some((x) => x?.includes(q.trim())))
    .sort((a, b) => (a.kana ?? a.name).localeCompare(b.kana ?? b.name, "ja"));
  const add = (): void => {
    const name = window.prompt("名前");
    if (!name?.trim()) return;
    const p: Person = { id: newId(), name: name.trim(), category: cat ?? "friend" };
    report(change((cur) => ({ ...cur, people: [...cur.people, p] })));
    openPerson({ kind: "person", id: p.id });
  };
  return (
    <div style={page}>
      <div style={head}>
        <button type="button" onClick={onClose} aria-label="閉じる" style={{ background: "transparent", border: "none", color: TEXT_SUB, fontSize: "1.2rem", padding: "4px 8px" }}>
          ✕
        </button>
        <span style={{ flex: 1, fontSize: "1.05rem", fontWeight: 700, color: TEXT_MAIN }}>人 {book.people.length > 0 ? `${book.people.length}人` : ""}</span>
        <button type="button" onClick={add} style={{ ...secondaryButtonStyle, padding: "5px 12px", fontSize: "0.8rem" }}>
          ＋ 足す
        </button>
      </div>
      <div style={body}>
        {loaded && book.people.length === 0 && (
          <p style={{ margin: 0, fontSize: "0.84rem", color: TEXT_SUB, lineHeight: 1.7 }}>まだ人がいない。設定の「人間図鑑から取り込む」で、人と関係を入れられる。</p>
        )}
        {book.people.length > 0 && (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="名前・会社・関係で探す" style={{ ...inputStyle, fontSize: "0.88rem" }} />
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" onClick={() => setCat(null)} style={chipStyle(cat === null)}>
                全部
              </button>
              {CATS.map((c) => (
                <button key={c} type="button" onClick={() => setCat(cat === c ? null : c)} style={chipStyle(cat === c)}>
                  {PERSON_CATEGORY_LABEL[c]} {book.people.filter((p) => p.category === c).length}
                </button>
              ))}
            </div>
          </>
        )}
        <div>
          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openPerson({ kind: "person", id: p.id })}
              style={{ display: "flex", width: "100%", alignItems: "baseline", gap: 10, background: "transparent", border: "none", borderBottom: `1px solid ${LINE}`, padding: "10px 2px", textAlign: "left" }}
            >
              <span style={{ fontSize: "0.92rem", color: TEXT_MAIN, flexShrink: 0 }}>{p.name}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.74rem", color: TEXT_MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{personLine(p)}</span>
              <span style={{ color: TEXT_MUTED }}>›</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/** App に1つ置く。人のページ・どっちの・一覧を重ねて出す（一覧の上に人のページ） */
const PersonHost: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const [list, setList] = useState(false);
  const [personId, setPersonId] = useState<string | null>(null);
  const [choose, setChoose] = useState<Extract<PersonOpen, { kind: "choose" }> | null>(null);
  useEffect(
    () =>
      onPersonOpen((o) => {
        if (o.kind === "list") setList(true);
        else if (o.kind === "person") setPersonId(o.id);
        else setChoose(o);
      }),
    [],
  );
  const jump = (date: string): void => {
    setPersonId(null);
    setList(false);
    closeSearch();
    // 重なっている画面を閉じる「戻る」が済んでから移る
    setTimeout(() => {
      setHibiDate(date);
      onOpen("hibi");
    }, 60);
  };
  return (
    <>
      {list && <PeopleList onClose={() => setList(false)} />}
      {personId && <PersonPage key={personId} id={personId} onClose={() => setPersonId(null)} onJump={jump} />}
      {choose && (
        <ChooseSheet
          ids={choose.ids}
          name={choose.name}
          entryId={choose.entryId}
          onClose={() => setChoose(null)}
          onPicked={(id) => {
            setChoose(null);
            setPersonId(id);
          }}
        />
      )}
    </>
  );
};

export default PersonHost;
