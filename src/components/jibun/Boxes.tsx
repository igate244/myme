// src/components/jibun/Boxes.tsx — CORE の箱の中に出すもの（質問カード・好きなものの一覧・インプット・読書記録・価値観）
import React from "react";
import type { ReadBook } from "../../domain/readingLog";
import { topRated } from "../../domain/readingLog";
import { matchCollection, type InputCount, type InputStats } from "../../domain/dailyInput";
import { COLLECTION_CATS, QUESTIONS, VALUE_MAX, VALUE_WORDS, addValue, lowerValue, raiseValue, type BoxId, type CollectionItem, type LikedRow, type SelfQA } from "../../domain/selfQA";
import type { FavoriteItem, StrategyItem, TruthField } from "../../domain/models";
import { FEELING_COLOR } from "../favorites/common";
import { certainty, isTruth, isUnfound, truthLead, truthText } from "../strategy/common";
import { cardLabelStyle, cardStyle, ACCENT, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, padding: 0, fontSize: "0.8rem" };

/** 箱の中の質問カード。first は次に答える質問（「まだのところを順に答える」用） */
export const QuestionCards: React.FC<{ qa: SelfQA; box: BoxId; first?: string; onAsk: (id: string, chain: boolean) => void }> = ({ qa, box, first, onAsk }) => {
  const qs = QUESTIONS.filter((q) => q.box === box);
  return (
    <section style={{ marginTop: 4 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
        <span style={{ ...cardLabelStyle, marginBottom: 0 }}>質問</span>
        {first && (
          <button type="button" onClick={() => onAsk(first, true)} style={{ ...linkBtn, marginLeft: "auto" }}>
            まだのところを順に答える ›
          </button>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {qs.map((q) => {
          const a = qa.answers[q.id];
          const text = a?.mine ?? a?.ai;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onAsk(q.id, false)}
              style={{ width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px", color: TEXT_MAIN }}
            >
              <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED }}>{q.text}</span>
              {text ? (
                <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.6, color: a?.mine ? TEXT_MAIN : TEXT_SUB, ...wrap }}>
                  {text}
                  {!a?.mine && <span style={{ marginLeft: 6, fontSize: "0.64rem", color: ACCENT, whiteSpace: "nowrap" }}>AIの下書き</span>}
                </span>
              ) : (
                <span style={{ display: "block", fontSize: "0.82rem", color: TEXT_MUTED, opacity: 0.75 }}>タップして答える</span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};

const chip: React.CSSProperties = { fontSize: "0.82rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap };

/** 好きなものの一覧（種類ごと）。名前だけのものと、理由や度合いまで書いたものを一緒に。♥は「大好き」 */
export const CollectionView: React.FC<{ rows: LikedRow[]; onAdd: (cat: string) => void; onOpen: (row: LikedRow) => void }> = ({ rows, onAdd, onOpen }) => (
  <section style={{ marginBottom: 18 }}>
    <span style={cardLabelStyle}>好きなものの一覧</span>
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {COLLECTION_CATS.map((c) => {
        const items = rows.filter((x) => x.cat === c.id);
        return (
          <div key={c.id} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "1rem" }}>{c.icon}</span>
              <span style={{ fontSize: "0.88rem", color: TEXT_MAIN, fontWeight: 700 }}>{c.label}</span>
              <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>{items.length || ""}</span>
              <button type="button" onClick={() => onAdd(c.id)} style={{ ...linkBtn, marginLeft: "auto", fontSize: "0.85rem", padding: "2px 4px" }}>
                ＋ 足す
              </button>
            </div>
            {items.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {items.map((r) => (
                  <button key={r.key} type="button" onClick={() => onOpen(r)} style={chip}>
                    {r.fav?.level === 3 && <span style={{ color: FEELING_COLOR.like, marginRight: 4, fontSize: "0.72rem" }}>♥</span>}
                    {r.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  </section>
);

/** 苦手なもの */
export const DislikesView: React.FC<{ list: FavoriteItem[]; onOpen: (item: FavoriteItem) => void; onAdd: () => void; onAll: () => void }> = ({ list, onOpen, onAdd, onAll }) => (
  <section style={{ marginBottom: 18 }}>
    <Head label="苦手なもの" onAdd={onAdd} />
    {list.length > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {list.map((x) => (
          <button key={x.id} type="button" onClick={() => onOpen(x)} style={{ ...chip, color: TEXT_SUB, borderColor: `${FEELING_COLOR.dislike}66` }}>
            {x.title}
          </button>
        ))}
      </div>
    )}
    <button type="button" onClick={onAll} style={{ ...linkBtn, marginTop: 10, display: "block" }}>
      理由や度合いで並べて、見つめ直す ›
    </button>
  </section>
);

const Head: React.FC<{ label: string; count?: number; onAdd: () => void }> = ({ label, count, onAdd }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
    <span style={{ ...cardLabelStyle, marginBottom: 0 }}>{label}</span>
    {count ? <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{count}</span> : null}
    <button type="button" onClick={onAdd} style={{ ...linkBtn, marginLeft: "auto", fontSize: "0.85rem", padding: "2px 4px" }}>
      ＋ 足す
    </button>
  </div>
);

const lineCard: React.CSSProperties = { width: "100%", textAlign: "left", background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px", color: TEXT_MAIN };
/** 箱の中に出す数。続きは「全部見る」から */
const SHOW = 5;

/** 見つけた真理（確かさの高い順） */
export const TruthsView: React.FC<{ items: StrategyItem[]; fieldsOf: (item: StrategyItem) => TruthField[]; onOpen: (item: StrategyItem) => void; onAdd: () => void; onAll: () => void }> = ({ items, fieldsOf, onOpen, onAdd, onAll }) => {
  const found = items
    .filter((i) => isTruth(i) && !isUnfound(i))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || certainty(b) - certainty(a) || (b.foundDate || "").localeCompare(a.foundDate || ""));
  return (
    <section style={{ marginBottom: 18 }}>
      <Head label="見つけた真理" count={found.length} onAdd={onAdd} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {found.slice(0, SHOW).map((t) => {
          const field = fieldsOf(t)[0];
          const meta = [field?.label, certainty(t) > 1 ? `${certainty(t)}回実感` : ""].filter(Boolean).join("・");
          return (
            <button key={t.id} type="button" onClick={() => onOpen(t)} style={{ ...lineCard, borderLeft: `3px solid ${field?.color ?? LINE_2}` }}>
              {meta && <span style={{ display: "block", fontSize: "0.7rem", color: TEXT_MUTED }}>{meta}</span>}
              <span style={{ fontSize: "0.92rem", lineHeight: 1.6, ...wrap }}>
                {truthLead(t) && <span style={{ color: TEXT_MUTED, fontSize: "0.82rem", marginRight: 6 }}>{truthLead(t)}</span>}
                {truthText(t)}
              </span>
            </button>
          );
        })}
        {found.length === 0 && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>「これは確かだ」と思ったことを一言で。</span>}
      </div>
      {items.some(isTruth) && (
        <button type="button" onClick={onAll} style={{ ...linkBtn, marginTop: 8 }}>
          真理図鑑を全部見る ›
        </button>
      )}
    </section>
  );
};

/** 刺さった言葉（★が先、新しい順） */
export const QuotesView: React.FC<{ items: StrategyItem[]; onOpen: (item: StrategyItem) => void; onAdd: () => void; onAll: () => void }> = ({ items, onOpen, onAdd, onAll }) => {
  const quotes = items.filter((i) => i.kind === "quote").sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  return (
    <section style={{ marginBottom: 18 }}>
      <Head label="刺さった言葉" count={quotes.length} onAdd={onAdd} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {quotes.slice(0, SHOW).map((q) => (
          <button key={q.id} type="button" onClick={() => onOpen(q)} style={lineCard}>
            <span style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.6, ...wrap }}>
              {q.pinned && <span style={{ color: ACCENT, marginRight: 4, fontSize: "0.8rem" }}>★</span>}「{q.title}」
            </span>
            {(q.source || q.detail) && <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, textAlign: "right", ...wrap }}>{[q.source, q.detail].filter(Boolean).join("　")}</span>}
          </button>
        ))}
        {quotes.length === 0 && <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>心に残った名言・歌詞・セリフを。</span>}
      </div>
      {quotes.length > SHOW && (
        <button type="button" onClick={onAll} style={{ ...linkBtn, marginTop: 8 }}>
          名言を全部見る ›
        </button>
      )}
    </section>
  );
};

/** 作品の札。好きなものの一覧にあるものは★、無いものは押すと一覧に足せる */
const TitleChip: React.FC<{ title: string; note?: string | number; collection: CollectionItem[]; onAdd: () => void }> = ({ title, note, collection, onAdd }) => {
  const liked = matchCollection(title, collection).length > 0;
  return (
    <button
      type="button"
      disabled={liked}
      onClick={onAdd}
      style={{ fontSize: "0.8rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${liked ? ACCENT + "88" : LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap }}
    >
      {liked && <span style={{ color: ACCENT }}>★</span>}
      {title}
      {note !== undefined && <span style={{ color: TEXT_MUTED, fontSize: "0.7rem", marginLeft: 4 }}>{note}</span>}
    </button>
  );
};

/** インプットの記録（日記の画面の1行と調子から） */
export const InputsView: React.FC<{ qa: SelfQA; collection: CollectionItem[]; stats: InputStats; canAsk: boolean; busy: boolean; onPrescribe: () => void; onAdd: (cat: string, title: string) => void }> = ({ qa, collection, stats, canAsk, busy, onPrescribe, onAdd }) => {
  const chips = (list: InputCount[]): React.ReactNode => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {list.map((x) => (
        <TitleChip key={x.title} title={x.title} note={x.count} collection={collection} onAdd={() => onAdd("other", x.title)} />
      ))}
    </div>
  );
  return (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>インプットの記録（日記の画面の1行から）</span>
      {stats.days === 0 ? (
        <p style={{ margin: 0, fontSize: "0.8rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
          日記の画面の「インプット」に、読んだ・聴いた・観たものを書いていくと、ここに集まる。調子と並べて、落ちた日に手に取ったものも見えてくる。
        </p>
      ) : (
        <div style={{ ...cardStyle, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
          {stats.low.length > 0 && (
            <div>
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>調子がいまいちの日に手に取ったもの</span>
              {chips(stats.low)}
            </div>
          )}
          <div>
            <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>よく出てくるもの（{stats.days}日分）</span>
            {chips(stats.all)}
          </div>
          <span style={{ fontSize: "0.68rem", color: TEXT_MUTED }}>★は好きなものの一覧にあるもの。ほかは押すと一覧に足せる。</span>
          {canAsk && (
            <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 8 }}>
              {qa.prescription && (
                <>
                  <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>
                    調子が落ちたときに効きそうなもの{qa.prescriptionDate ? `（${qa.prescriptionDate.replaceAll("-", "/")}）` : ""}
                  </span>
                  <span style={{ display: "block", fontSize: "0.88rem", color: TEXT_MAIN, lineHeight: 1.8, whiteSpace: "pre-wrap", ...wrap }}>{qa.prescription}</span>
                </>
              )}
              <button type="button" disabled={busy} onClick={onPrescribe} style={{ ...linkBtn, marginTop: 6 }}>
                {qa.prescription ? "もう一度考えてもらう" : "調子が落ちたときに効きそうなものを聞く（1円未満）"} ›
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

/** 読書記録アプリから取り込んだ本・漫画（評価の高い順） */
export const ReadingView: React.FC<{ books: ReadBook[]; collection: CollectionItem[]; onAdd: (cat: string, title: string) => void }> = ({ books, collection, onAdd }) => {
  return (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>読書記録から（評価の高い順）</span>
      <div style={{ ...cardStyle, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
        {(["book", "comic"] as const).map((kind) => {
          const list = topRated(books, kind, 12);
          if (list.length === 0) return null;
          return (
            <div key={kind}>
              <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>{kind === "book" ? "本" : "漫画"}</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {list.map((b) => (
                  <TitleChip key={b.id} title={b.title} note={b.score} collection={collection} onAdd={() => onAdd("books", b.title)} />
                ))}
              </div>
            </div>
          );
        })}
        <span style={{ fontSize: "0.68rem", color: TEXT_MUTED }}>
          {books.length}作品を取り込み済み。★は好きなものの一覧にあるもの。ほかは押すと足せる。読み終えた日は日記の画面にも出る。
        </span>
      </div>
    </section>
  );
};

/** 価値観カード（大事な順に選ぶ） */
export const ValuesView: React.FC<{ values: string[]; onChange: (fn: (cur: string[]) => string[]) => void }> = ({ values, onChange }) => {
  return (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>大事にしている価値観（大事な順に{VALUE_MAX}個まで）</span>
      {values.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 10 }}>
          {values.map((v, i) => (
            <div key={v} style={{ display: "flex", alignItems: "center", gap: 10, background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 10, padding: "7px 12px" }}>
              <span style={{ color: ACCENT, fontWeight: 700, width: 20, fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
              <span style={{ flex: 1, color: TEXT_MAIN, fontSize: "0.95rem" }}>{v}</span>
              <button
                type="button"
                disabled={i === 0}
                onClick={() => onChange((cur) => raiseValue(cur, v))}
                aria-label={`${v}を上へ`}
                style={{ ...linkBtn, color: i === 0 ? LINE_2 : TEXT_SUB, fontSize: "0.95rem", padding: "2px 8px" }}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === values.length - 1}
                onClick={() => onChange((cur) => lowerValue(cur, v))}
                aria-label={`${v}を下へ`}
                style={{ ...linkBtn, color: i === values.length - 1 ? LINE_2 : TEXT_SUB, fontSize: "0.95rem", padding: "2px 8px" }}
              >
                ↓
              </button>
              <button type="button" onClick={() => onChange((cur) => cur.filter((x) => x !== v))} aria-label={`${v}を外す`} style={{ ...linkBtn, color: TEXT_MUTED, fontSize: "0.9rem", padding: "0 4px" }}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {VALUE_WORDS.filter((w) => !values.includes(w)).map((w) => (
          <button
            key={w}
            type="button"
            disabled={values.length >= VALUE_MAX}
            onClick={() => onChange((cur) => addValue(cur, w))}
            style={{ fontSize: "0.8rem", color: values.length >= VALUE_MAX ? LINE_2 : TEXT_SUB, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "4px 11px" }}
          >
            {w}
          </button>
        ))}
      </div>
      <span style={{ display: "block", fontSize: "0.72rem", color: TEXT_MUTED, marginTop: 6 }}>押した順に並ぶ。↑↓で順番を入れかえ、×で外す。</span>
    </section>
  );
};
