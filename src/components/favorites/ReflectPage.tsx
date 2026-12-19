// src/components/favorites/ReflectPage.tsx — 好き・嫌いから自分を見つめ直す
//
// 並べるもの：
//   1. 数（好き・嫌い、ジャンルごと）
//   2. 好きに共通するポイント・嫌いに共通するポイント（ジャンルをまたいで集計）
//   3. 好きにも嫌いにも出てくるポイント（同じ要素が、ものによって逆に働いている）
//   4. 理由を並べて読む（好きの理由・嫌いの理由をまとめて）
//   5. 問いかけと、気づいたことのメモ
import React, { useMemo, useState } from "react";
import type { FavoriteFeeling, FavoriteGenre, FavoriteInsight, FavoriteItem } from "../../domain/models";
import { genreOf, genreSummary, pointRanking, sharedPoints } from "../../domain/favorites";
import {
  SURFACE,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  DANGER_COLOR,
  textareaStyle,
  primaryButtonStyle,
  emptyStateStyle,
  chipStyle,
} from "../uiStyles";
import { FEELING_COLOR, FEELING_LABEL } from "./common";

type Props = {
  items: FavoriteItem[];
  genres: FavoriteGenre[];
  insights: FavoriteInsight[];
  onOpen: (item: FavoriteItem) => void;
  onAddInsight: (text: string) => Promise<void>;
  onRemoveInsight: (id: string) => Promise<void>;
};

const panel: React.CSSProperties = {
  background: SURFACE,
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  padding: "14px 16px",
  minWidth: 0,
};

const heading: React.CSSProperties = { fontSize: "0.78rem", color: TEXT_MUTED, fontWeight: 700, margin: "0 0 10px" };

const wrapText: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

/** 問いかけ。日付ごとに1つ（毎回同じだと飽きるので） */
const QUESTIONS = [
  "好きなものに共通しているのは、自分が「こうありたい」と思っている姿？",
  "嫌いなものは、自分が昔やってしまったことや、怖れていることと重なっていない？",
  "子どもの頃から変わらず好きなものは何？逆に、好みが変わったきっかけは？",
  "好きなものを、人にどう説明する？その説明に、自分の価値観が出ていない？",
  "同じポイントが好きにも嫌いにも出ているなら、どこで分かれている？",
  "大好きなものを1つ失うとしたら、何が一番寂しい？",
  "最近、好きなものに触れる時間は取れてる？",
];

const questionOfToday = (): string => {
  const d = new Date();
  const n = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
  return QUESTIONS[n % QUESTIONS.length];
};

const PointList: React.FC<{ feeling: FavoriteFeeling; items: FavoriteItem[] }> = ({ feeling, items }) => {
  const ranking = useMemo(() => pointRanking(items, feeling).slice(0, 8), [items, feeling]);
  const total = items.filter((i) => i.feeling === feeling).length;
  const color = FEELING_COLOR[feeling];
  const max = ranking[0]?.count ?? 1;

  return (
    <div style={panel}>
      <div style={{ ...heading, color }}>{FEELING_LABEL[feeling]}に共通するポイント</div>
      {ranking.length === 0 ? (
        <p style={{ margin: 0, fontSize: "0.82rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
          {total === 0 ? `まだ${FEELING_LABEL[feeling]}なものがない。` : "ポイントを付けると、ここに共通点が出てくる。"}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {ranking.map((p) => (
            <div key={p.point} style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontWeight: 700, fontSize: "0.95rem", color: TEXT_MAIN, ...wrapText, minWidth: 0 }}>{p.point}</span>
                <span style={{ fontSize: "0.75rem", color: TEXT_MUTED, flexShrink: 0 }}>{p.count}件</span>
              </div>
              <div style={{ height: 3, background: LINE, borderRadius: 2, margin: "4px 0" }}>
                <div style={{ width: `${(p.count / max) * 100}%`, height: "100%", background: color, borderRadius: 2, opacity: 0.8 }} />
              </div>
              <div style={{ fontSize: "0.76rem", color: TEXT_SUB, lineHeight: 1.6, ...wrapText }}>{p.titles.join("・")}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ReflectPage: React.FC<Props> = ({ items, genres, insights, onOpen, onAddInsight, onRemoveInsight }) => {
  const [reasonFeeling, setReasonFeeling] = useState<FavoriteFeeling>("like");
  const [draft, setDraft] = useState("");
  const [savingInsight, setSavingInsight] = useState(false);

  const likes = items.filter((i) => i.feeling === "like").length;
  const dislikes = items.length - likes;
  const summary = useMemo(() => genreSummary(items, genres).filter((r) => r.like + r.dislike > 0), [items, genres]);
  const shared = useMemo(() => sharedPoints(items), [items]);
  const reasons = useMemo(
    () => items.filter((i) => i.feeling === reasonFeeling && i.reason).sort((a, b) => b.level - a.level || b.updatedAt - a.updatedAt),
    [items, reasonFeeling],
  );
  const noReason = items.filter((i) => !i.reason);

  if (items.length === 0) {
    return (
      <p style={emptyStateStyle}>
        まだ何も書いてない。
        <br />
        好きなもの・嫌いなものが10個くらい集まると、共通点が見えてくる。
      </p>
    );
  }

  const submitInsight = async (): Promise<void> => {
    const text = draft.trim();
    if (!text) return;
    setSavingInsight(true);
    try {
      await onAddInsight(text);
      setDraft("");
    } finally {
      setSavingInsight(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* 1. 数 */}
      <div style={panel}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, marginBottom: summary.length ? 12 : 0 }}>
          {(["like", "dislike"] as const).map((f) => (
            <div key={f}>
              <div style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>{FEELING_LABEL[f]}</div>
              <div style={{ fontSize: "1.5rem", fontWeight: 700, color: FEELING_COLOR[f] }}>
                {f === "like" ? likes : dislikes}
                <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, fontWeight: 500, marginLeft: 2 }}>件</span>
              </div>
            </div>
          ))}
        </div>
        {summary.map((row) => {
          const total = row.like + row.dislike;
          return (
            <div key={row.genre.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 7.5em) minmax(0, 1fr) auto", alignItems: "center", gap: 8, padding: "4px 0" }}>
              <span style={{ fontSize: "0.82rem", color: TEXT_SUB, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {row.genre.icon} {row.genre.label}
              </span>
              <span style={{ display: "flex", height: 6, borderRadius: 3, overflow: "hidden", background: LINE }}>
                <span style={{ width: `${(row.like / total) * 100}%`, background: FEELING_COLOR.like }} />
                <span style={{ width: `${(row.dislike / total) * 100}%`, background: FEELING_COLOR.dislike }} />
              </span>
              <span style={{ fontSize: "0.74rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>
                {row.like} / {row.dislike}
              </span>
            </div>
          );
        })}
      </div>

      {/* 2. 共通するポイント */}
      <PointList feeling="like" items={items} />
      <PointList feeling="dislike" items={items} />

      {/* 3. 好きにも嫌いにも出てくる */}
      {shared.length > 0 && (
        <div style={panel}>
          <div style={heading}>好きにも嫌いにも出てくるポイント</div>
          <p style={{ margin: "-4px 0 10px", fontSize: "0.76rem", color: TEXT_MUTED, lineHeight: 1.6 }}>
            同じ要素が、ものによって好きにも嫌いにも働いている。どこで分かれるかに、自分のこだわりが出ているかも。
          </p>
          {shared.map((s) => (
            <div key={s.point} style={{ padding: "8px 0", borderTop: `1px solid ${LINE}`, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "0.92rem", ...wrapText }}>{s.point}</div>
              <div style={{ fontSize: "0.78rem", lineHeight: 1.7, ...wrapText }}>
                <span style={{ color: FEELING_COLOR.like }}>好き：</span>
                <span style={{ color: TEXT_SUB }}>{s.likes.join("・")}</span>
              </div>
              <div style={{ fontSize: "0.78rem", lineHeight: 1.7, ...wrapText }}>
                <span style={{ color: FEELING_COLOR.dislike }}>嫌い：</span>
                <span style={{ color: TEXT_SUB }}>{s.dislikes.join("・")}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. 理由を並べて読む */}
      <div style={panel}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
          <div style={{ ...heading, margin: 0 }}>理由を並べて読む</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["like", "dislike"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setReasonFeeling(f)} style={chipStyle(reasonFeeling === f, FEELING_COLOR[f])}>
                {FEELING_LABEL[f]}
              </button>
            ))}
          </div>
        </div>
        {reasons.length === 0 ? (
          <p style={{ margin: 0, fontSize: "0.82rem", color: TEXT_MUTED }}>理由が書いてあるものがまだない。</p>
        ) : (
          reasons.map((item) => {
            const genre = genreOf(item, genres);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpen(item)}
                style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: `1px solid ${LINE}`, padding: "10px 0", color: "inherit", minWidth: 0 }}
              >
                <div style={{ fontSize: "0.76rem", color: TEXT_MUTED, ...wrapText }}>
                  {genre.icon} {item.title}
                </div>
                <div style={{ fontSize: "0.9rem", color: TEXT_MAIN, lineHeight: 1.7, marginTop: 2, whiteSpace: "pre-wrap", ...wrapText }}>{item.reason}</div>
              </button>
            );
          })
        )}
        {noReason.length > 0 && (
          <p style={{ margin: "10px 0 0", fontSize: "0.76rem", color: TEXT_MUTED, lineHeight: 1.6 }}>
            理由がまだのもの：{noReason.length}件（{noReason.slice(0, 3).map((i) => i.title).join("・")}
            {noReason.length > 3 ? "…" : ""}）
          </p>
        )}
      </div>

      {/* 5. 問いかけと気づき */}
      <div style={panel}>
        <div style={heading}>今日の問い</div>
        <p style={{ margin: "0 0 12px", fontSize: "0.95rem", lineHeight: 1.7, color: TEXT_MAIN }}>{questionOfToday()}</p>
        <textarea
          style={{ ...textareaStyle, minHeight: 72 }}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="ここから見えた自分を書いておく"
        />
        <button
          type="button"
          onClick={() => void submitInsight()}
          disabled={!draft.trim() || savingInsight}
          style={{ ...primaryButtonStyle, marginTop: 8, opacity: draft.trim() ? 1 : 0.5 }}
        >
          {savingInsight ? "保存中…" : "気づきを残す"}
        </button>
        {insights.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={heading}>これまでの気づき</div>
            {insights.map((ins) => (
              <div key={ins.id} style={{ borderTop: `1px solid ${LINE}`, padding: "10px 0", display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{ins.date.replaceAll("-", "/")}</div>
                  <div style={{ fontSize: "0.9rem", lineHeight: 1.7, whiteSpace: "pre-wrap", ...wrapText }}>{ins.text}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("この気づきを消しますか？")) void onRemoveInsight(ins.id);
                  }}
                  style={{ background: "transparent", border: "none", color: DANGER_COLOR, fontSize: "0.76rem", padding: 4, flexShrink: 0 }}
                >
                  消す
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ReflectPage;
