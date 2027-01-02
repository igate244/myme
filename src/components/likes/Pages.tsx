// src/components/likes/Pages.tsx — 「知る」の最初の画面（今のいちばんが並ぶ）と、その奥（種類ごと・見つけた順・重なる言葉・種類を作る）
// 見た目：文字の大きさと余白だけで見せる。カードは空欄と下の入口だけ。答えた数・達成度・「あなたはこういう人」は出さない
import React, { useMemo, useState } from "react";
import { KIND_IDEAS, blanks, cleanLabel, findKind, foundOrder, kindGroup, kindLine, restNames, sharedWords, spanLabel, whenText, type Blank, type KindGroup, type LikeKind, type LikeRow } from "../../domain/likes";
import { Shell } from "../jibun/Sheets";
import { ACCENT, LINE, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, glass, inputStyle, primaryButtonStyle } from "../uiStyles";
import type { Likes } from "./useLikes";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const bare: React.CSSProperties = { display: "block", width: "100%", minWidth: 0, background: "transparent", border: "none", padding: 0, textAlign: "left", color: TEXT_MAIN };
const kindText: React.CSSProperties = { display: "block", fontSize: "0.82rem", color: TEXT_MUTED, letterSpacing: "0.02em" };
const headText: React.CSSProperties = { display: "block", fontSize: "0.84rem", color: TEXT_MUTED };
const linkText: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: "8px 0", fontSize: "0.84rem", textAlign: "left" };
const inset = { padding: "0 8px" };

/** 長い言葉は小さくして、3行まで */
const bigText = (title: string, base = 1.55): React.CSSProperties => ({
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 3,
  overflow: "hidden",
  fontSize: `${title.length > 40 ? 1.05 : title.length > 20 ? 1.25 : base}rem`,
  fontWeight: 500,
  lineHeight: 1.4,
  ...wrap,
});

const KindSection: React.FC<{ group: KindGroup; onOpen: () => void }> = ({ group, onOpen }) => {
  const { top, rest, kind } = group;
  const { names, more } = restNames(rest);
  return (
    <button type="button" onClick={onOpen} style={{ ...bare, marginBottom: 26 }}>
      <span style={kindText}>好きな{kind.label}</span>
      {top && <span style={bigText(top.title)}>{top.title}</span>}
      {!top && <span style={{ display: "block", fontSize: "0.95rem", color: TEXT_MUTED, marginTop: 2 }}>前に好きだったものが{group.rows.length}つ</span>}
      {names.length > 0 && (
        <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.75, color: TEXT_SUB, marginTop: 4, ...wrap }}>
          {names.map((n, i) => (
            <span key={`${i}-${n}`} style={{ display: "inline-block", maxWidth: "100%", marginRight: 15 }}>{n}</span>
          ))}
          {more > 0 && <span style={{ color: TEXT_MUTED, whiteSpace: "nowrap" }}>ほか{more}</span>}
        </span>
      )}
    </button>
  );
};

const BlankRow: React.FC<{ blank: Blank; onWrite: () => void }> = ({ blank, onWrite }) => (
  <button
    type="button"
    onClick={onWrite}
    aria-label={`好きな${blank.label}を書く`}
    style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 60, padding: "10px 16px", borderRadius: 20, border: "none", background: SURFACE, color: TEXT_MUTED, fontSize: "1.02rem", textAlign: "left" }}
  >
    <span style={{ flexShrink: 0, maxWidth: "76%", ...wrap }}>好きな{blank.label}</span>
    <span aria-hidden="true" style={{ flex: "0 1000 92px", minWidth: 12, alignSelf: "center", height: "1.1em", borderBottom: `1px solid ${ACCENT}73` }} />
    <span style={{ marginLeft: "auto", color: ACCENT, fontSize: "0.9rem", whiteSpace: "nowrap" }}>書く</span>
  </button>
);

export const MenuCard: React.FC<{ rows: Array<{ label: string; side?: string; onClick: () => void } | null> }> = ({ rows }) => (
  <div style={{ ...glass, overflow: "hidden", marginBottom: 14 }}>
    {rows.flatMap((r, i) =>
      r
        ? [
            <button key={r.label} type="button" onClick={r.onClick} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 54, padding: "10px 16px", background: "transparent", border: "none", borderTop: rows.slice(0, i).some(Boolean) ? `1px solid ${LINE}` : "none", color: TEXT_MAIN, fontSize: "0.97rem", textAlign: "left" }}>
              <span style={{ minWidth: 0, ...wrap }}>{r.label}</span>
              <span style={{ marginLeft: "auto", color: TEXT_MUTED, fontSize: "0.84rem", whiteSpace: "nowrap" }}>{r.side ? `${r.side} ` : ""}›</span>
            </button>,
          ]
        : [],
    )}
  </div>
);

export const LikesHome: React.FC<{ likes: Likes; today: string; onWrite: (blank: Blank) => void; onKind: (id: string) => void; onWord: (word: string) => void; onAll: () => void; onMake: () => void; onOld: () => void }> = ({ likes, today, onWrite, onKind, onWord, onAll, onMake, onOld }) => {
  const groups = useMemo(() => likes.kinds.map((k) => kindGroup(k, likes.rows)).filter((g) => g.rows.length > 0), [likes.kinds, likes.rows]);
  const empty = useMemo(() => blanks(likes.rows, likes.book, today), [likes.rows, likes.book, today]);
  const words = useMemo(() => sharedWords(likes.rows), [likes.rows]);
  const few = groups.length < 3;
  const blankList = (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, margin: few ? "4px 0 0" : "0 0 24px" }}>
      {empty.map((b) => (
        <BlankRow key={b.label} blank={b} onWrite={() => onWrite(b)} />
      ))}
      {few && <span style={{ ...headText, padding: "6px 8px" }}>思いついた所だけでいい</span>}
    </div>
  );
  return (
    <>
      {!few && blankList}
      <div style={inset}>
        {groups.map((g) => (
          <KindSection key={g.kind.id} group={g} onOpen={() => onKind(g.kind.id)} />
        ))}
      </div>
      {few && blankList}
      {words.length > 0 && (
        <section aria-label="よく重なる言葉" style={{ ...inset, margin: "22px 0 30px" }}>
          <span style={headText}>よく重なる言葉</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 22px" }}>
            {words.map((w, i) => (
              <button key={w.word} type="button" onClick={() => onWord(w.word)} style={{ background: "transparent", border: "none", padding: "6px 0", fontWeight: i === 0 ? 500 : 400, fontSize: i === 0 ? "1.7rem" : i === 1 ? "1.35rem" : "1.1rem", color: i === 0 ? ACCENT : i === 1 ? TEXT_MAIN : TEXT_SUB, ...wrap }}>
                {w.word}
              </button>
            ))}
          </div>
        </section>
      )}
      <div style={{ marginTop: 28 }}>
        <MenuCard rows={[likes.rows.length > 0 ? { label: "見つけた順に見る", onClick: onAll } : null, { label: "好きな〇〇を作る", onClick: onMake }, { label: "前からの記録", onClick: onOld }]} />
      </div>
    </>
  );
};

/** 1つの好き（名前と、あれば ひとこと・どこが好き） */
const RowBody: React.FC<{ row: LikeRow; size?: string }> = ({ row, size = "1.15rem" }) => {
  const sub = [row.note ?? row.fav?.reason ?? row.quote?.source, row.points.join("・")].filter(Boolean).join("　");
  return (
    <>
      <span style={{ display: "block", fontSize: size, lineHeight: 1.5, color: row.until ? TEXT_MUTED : TEXT_MAIN, ...wrap }}>{row.title}</span>
      {sub && <span style={{ display: "block", fontSize: "0.84rem", lineHeight: 1.6, color: TEXT_MUTED, ...wrap }}>{sub}</span>}
    </>
  );
};

/** 好きな〇〇を1つ開いた画面：今のいちばん → 昔の好きが時期ごとに線でつながる */
export const KindPage: React.FC<{ kind: LikeKind; likes: Likes; today: string; onOpen: (row: LikeRow) => void; onWrite: () => void; onQuotes: () => void; onGone: () => void }> = ({ kind, likes, today, onOpen, onWrite, onQuotes, onGone }) => {
  const group = useMemo(() => kindGroup(kind, likes.rows), [kind, likes.rows]);
  const { dated, undated } = useMemo(() => kindLine(group), [group]);
  const [naming, setNaming] = useState(false);
  const { top } = group;
  const from = top?.spans.find((s) => !s.to)?.from;
  return (
    <div style={inset}>
      {top ? (
        <button type="button" onClick={() => onOpen(top)} style={{ ...bare, marginBottom: 30 }}>
          <span style={kindText}>今の、好きな{kind.label}</span>
          <span style={{ ...bigText(top.title, 1.9), WebkitLineClamp: 12 }}>{top.title}</span>
          {(from ?? top.since) && <span style={{ ...kindText, marginTop: 4 }}>{from ? `${whenText(from, today)}から、いちばん` : `${whenText(top.since!, today)}から`}</span>}
          {(top.note || top.points.length > 0) && <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.7, color: TEXT_SUB, marginTop: 4, ...wrap }}>{[top.note, top.points.join("・")].filter(Boolean).join("　")}</span>}
        </button>
      ) : (
        <div style={{ margin: "0 -8px 26px" }}>
          <BlankRow blank={{ label: kind.label, kind: kind.id }} onWrite={onWrite} />
        </div>
      )}
      {dated.length > 0 && (
        <div style={{ borderLeft: `1px solid ${ACCENT}47`, marginLeft: 4, paddingLeft: 21 }}>
          {dated.map((r) => (
            <button key={r.key} type="button" onClick={() => onOpen(r)} style={{ ...bare, position: "relative", marginBottom: 22, overflow: "visible" }}>
              <span aria-hidden="true" style={{ position: "absolute", left: -25, top: 7, width: 7, height: 7, borderRadius: 9, background: r.until ? "#5b5147" : "#8d7757" }} />
              <span style={kindText}>{spanLabel(r, today)}</span>
              <RowBody row={r} />
            </button>
          ))}
        </div>
      )}
      {undated.length > 0 && (
        <section style={{ marginTop: dated.length ? 8 : 0 }}>
          <span style={{ ...headText, marginBottom: 6 }}>いつからかは分からない</span>
          {undated.map((r) => (
            <button key={r.key} type="button" onClick={() => onOpen(r)} style={{ ...bare, padding: "10px 0", borderTop: `1px solid ${LINE}` }}>
              <RowBody row={r} />
            </button>
          ))}
        </section>
      )}
      {group.rows.some((r) => r.quote) && <button type="button" onClick={onQuotes} style={{ ...linkText, display: "block", marginTop: 14 }}>刺さった言葉を、出どころと一緒に見る ›</button>}
      {kind.own && (
        <div style={{ display: "flex", gap: 20, marginTop: 24 }}>
          <button type="button" onClick={() => setNaming(true)} style={{ ...linkText, color: TEXT_SUB }}>種類の名前を変える</button>
          {group.rows.length === 0 && (
            <button type="button" disabled={likes.saving} onClick={() => void likes.dropKind(kind.id).then((ok) => ok && onGone())} style={{ ...linkText, color: TEXT_SUB }}>この種類をなくす</button>
          )}
        </div>
      )}
      {naming && <NameSheet kind={kind} likes={likes} onClose={() => setNaming(false)} />}
    </div>
  );
};

const NameSheet: React.FC<{ kind: LikeKind; likes: Likes; onClose: () => void }> = ({ kind, likes, onClose }) => {
  const [v, setV] = useState(kind.label);
  const same = findKind(likes.book, v);
  const taken = same !== undefined && same.id !== kind.id;
  return (
    <Shell onClose={onClose}>
      <span style={headText}>種類の名前</span>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ whiteSpace: "nowrap" }}>好きな</span>
        <input aria-label="種類の名前" value={v} maxLength={20} onChange={(e) => setV(e.target.value)} autoFocus style={inputStyle} />
      </div>
      {taken && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>「好きな{same.label}」はもうある</span>}
      <button type="button" disabled={!cleanLabel(v) || taken || likes.saving} onClick={() => void (v === kind.label ? Promise.resolve(true) : likes.rename(kind.id, v)).then((ok) => ok && onClose())} style={{ ...primaryButtonStyle, opacity: !cleanLabel(v) || taken ? 0.5 : 1 }}>保存</button>
    </Shell>
  );
};

/** 全部を、見つけた順に1行ずつ */
export const FoundPage: React.FC<{ likes: Likes; onOpen: (row: LikeRow) => void }> = ({ likes, onOpen }) => {
  const groups = useMemo(() => foundOrder(likes.rows), [likes.rows]);
  const label = new Map(likes.kinds.map((k) => [k.id, k.label]));
  return (
    <div style={inset}>
      {groups.map((g) => (
        <section key={g.label} style={{ marginBottom: 20 }}>
          <span style={headText}>{g.label}</span>
          {g.rows.map((r, i) => (
            <button key={r.key} type="button" onClick={() => onOpen(r)} style={{ ...bare, display: "flex", gap: 12, padding: "12px 0", borderTop: i ? `1px solid ${LINE}` : "none" }}>
              {r.since && <span style={{ width: 38, flexShrink: 0, fontSize: "0.8rem", color: TEXT_MUTED, paddingTop: 1 }}>{r.since.length === 10 ? `${Number(r.since.slice(8))}日` : ""}</span>}
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={kindText}>{r.until ? "前に好きだった" : "好きな"}{label.get(r.kind)}</span>
                <RowBody row={r} />
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
};

/** 「静か」でつながる好き */
export const WordPage: React.FC<{ word: string; likes: Likes; onOpen: (row: LikeRow) => void }> = ({ word, likes, onOpen }) => {
  const rows = likes.rows.filter((r) => r.points.includes(word)).sort((a, b) => Number(Boolean(a.until)) - Number(Boolean(b.until)) || b.at - a.at);
  const label = new Map(likes.kinds.map((k) => [k.id, k.label]));
  return (
    <div style={inset}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "0 12px", marginBottom: 14 }}>
        <span style={{ fontSize: "1.9rem", fontWeight: 500, color: ACCENT, ...wrap }}>{word}</span>
        <span style={headText}>でつながる{rows.length}つ</span>
      </div>
      {rows.map((r) => (
        <button key={r.key} type="button" onClick={() => onOpen(r)} style={{ ...bare, padding: "12px 0", borderTop: `1px solid ${LINE}` }}>
          <span style={kindText}>{r.until ? "前に好きだった" : "好きな"}{label.get(r.kind)}</span>
          <span style={{ display: "block", fontSize: "1.15rem", lineHeight: 1.5, color: r.until ? TEXT_MUTED : TEXT_MAIN, ...wrap }}>{r.title}</span>
        </button>
      ))}
    </div>
  );
};

/** 好きな〇〇を作る */
export const MakePage: React.FC<{ likes: Likes; onMake: (label: string) => void; onHave: (id: string) => void }> = ({ likes, onMake, onHave }) => {
  const [v, setV] = useState("");
  const have = cleanLabel(v) ? findKind(likes.book, v) : undefined;
  const go = (): void => {
    if (have) onHave(have.id);
    else if (cleanLabel(v)) onMake(cleanLabel(v));
  };
  return (
    <form style={inset} onSubmit={(e) => { e.preventDefault(); go(); }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, margin: "14px 0 30px" }}>
        <span style={{ fontSize: "1.5rem", fontWeight: 500, whiteSpace: "nowrap", paddingBottom: 9 }}>好きな</span>
        <input aria-label="好きな〇〇" value={v} maxLength={20} onChange={(e) => setV(e.target.value)} enterKeyHint="done" style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", borderBottom: `1px solid ${ACCENT}88`, outline: "none", borderRadius: 0, color: TEXT_MAIN, fontSize: "1.5rem", fontWeight: 500, padding: "4px 0 9px", fontFamily: "inherit" }} />
      </div>
      <span style={{ ...headText, marginBottom: 10 }}>たとえば</span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 30 }}>
        {KIND_IDEAS.filter((l) => !findKind(likes.book, l)).map((l) => (
          <button key={l} type="button" onClick={() => setV(l)} style={{ minHeight: 38, padding: "8px 15px", borderRadius: 999, border: "none", background: "rgba(255,244,224,0.055)", color: TEXT_SUB, fontSize: "0.92rem" }}>{l}</button>
        ))}
      </div>
      <button type="submit" disabled={!cleanLabel(v) || likes.saving} style={{ ...primaryButtonStyle, opacity: cleanLabel(v) ? 1 : 0.5 }}>{have ? `もうある「好きな${have.label}」を開く` : "作る"}</button>
    </form>
  );
};
