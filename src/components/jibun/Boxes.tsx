// src/components/jibun/Boxes.tsx — CORE の箱の中に出すもの（質問カード・好きなものの一覧・インプット・読書記録・価値観）
import React from "react";
import type { ReadBook } from "../../domain/readingLog";
import { topRated } from "../../domain/readingLog";
import { matchCollection, type InputCount, type InputStats } from "../../domain/dailyInput";
import { COLLECTION_CATS, QUESTIONS, VALUE_MAX, VALUE_WORDS, addValue, lowerValue, raiseValue, type BoxId, type CollectionItem, type SelfQA } from "../../domain/selfQA";
import { cardLabelStyle, cardStyle, secondaryButtonStyle, ACCENT, LINE, LINE_2, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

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

/** 好きなものの一覧（種類ごと）。oldCount は前の「好きなもの」に書いた件数 */
export const CollectionView: React.FC<{ collection: CollectionItem[]; oldCount: number; onAddOld: () => void; onEdit: (cat: string, item: CollectionItem | null) => void }> = ({ collection, oldCount, onAddOld, onEdit }) => {
  return (
    <section style={{ marginBottom: 18 }}>
      <span style={cardLabelStyle}>好きなものの一覧</span>
      {collection.length === 0 && oldCount > 0 && (
        <section style={{ ...cardStyle, padding: "10px 12px" }}>
          <span style={{ fontSize: "0.84rem", color: TEXT_SUB }}>前の「好きなもの」に書いた {oldCount}件を、この一覧に入れられる。</span>
          <button type="button" onClick={onAddOld} style={{ ...secondaryButtonStyle, marginTop: 8 }}>
            前の好きなものを入れる
          </button>
        </section>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {COLLECTION_CATS.map((c) => {
          const items = collection.filter((x) => x.cat === c.id).sort((a, b) => a.createdAt - b.createdAt);
          return (
            <div key={c.id} style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "1rem" }}>{c.icon}</span>
                <span style={{ fontSize: "0.88rem", color: TEXT_MAIN, fontWeight: 700 }}>{c.label}</span>
                <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>{items.length || ""}</span>
                <button type="button" onClick={() => onEdit(c.id, null)} style={{ ...linkBtn, marginLeft: "auto", fontSize: "0.85rem", padding: "2px 4px" }}>
                  ＋ 足す
                </button>
              </div>
              {items.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onEdit(c.id, it)}
                      style={{ fontSize: "0.82rem", color: TEXT_MAIN, background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 999, padding: "3px 10px", ...wrap }}
                    >
                      {it.title}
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
export const InputsView: React.FC<{ qa: SelfQA; stats: InputStats; canAsk: boolean; busy: boolean; onPrescribe: () => void; onAdd: (cat: string, title: string) => void }> = ({ qa, stats, canAsk, busy, onPrescribe, onAdd }) => {
  const chips = (list: InputCount[]): React.ReactNode => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {list.map((x) => (
        <TitleChip key={x.title} title={x.title} note={x.count} collection={qa.collection} onAdd={() => onAdd("other", x.title)} />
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
