// src/components/hibi/DiaryStatsPage.tsx — 日記の分析（2026-12-20 追加、#/stats。日々から開く）
//
// 10年日記のホームにあった数字（日記・文字・写真・タグ）に、年ごと・月ごと・よく使うタグ・よく書いた場所を足したもの。
// 計算は src/domain/diary.ts の diaryStats。
import React, { useMemo, useState } from "react";
import { diaryStats } from "../../domain/diary";
import SectionHeader from "../SectionHeader";
import { useDiary } from "./useDiary";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  cardStyle,
  cardLabelStyle,
  chipStyle,
  emptyStateStyle,
  errorTextStyle,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
} from "../uiStyles";

const n = (v: number): string => v.toLocaleString();
const ymd = (d: string): string => d.replaceAll("-", "/");

const Big: React.FC<{ label: string; value: number; unit: string }> = ({ label, value, unit }) => (
  <div style={{ background: "transparent", border: `1px solid ${LINE}`, borderRadius: 12, padding: "12px 14px" }}>
    <span style={{ ...cardLabelStyle, marginBottom: 2 }}>{label}</span>
    <span style={{ fontSize: "1.5rem", fontWeight: 800, color: TEXT_MAIN }}>{n(value)}</span>
    <span style={{ fontSize: "0.78rem", color: TEXT_MUTED, marginLeft: 3 }}>{unit}</span>
  </div>
);

/** 横棒の一覧（名前・棒・数） */
const Bars: React.FC<{ rows: Array<{ name: string; value: number; note?: string }> }> = ({ rows }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
      {rows.map((r) => (
        <div key={r.name} style={{ display: "grid", gridTemplateColumns: "minmax(0, 7.5em) minmax(0, 1fr) auto", gap: 8, alignItems: "center", fontSize: "0.82rem" }}>
          <span style={{ color: TEXT_SUB, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
          <span style={{ height: 8, borderRadius: 4, background: `${ACCENT}22`, overflow: "hidden" }}>
            <span style={{ display: "block", height: "100%", width: `${(r.value / max) * 100}%`, background: ACCENT, borderRadius: 4 }} />
          </span>
          <span style={{ color: TEXT_MAIN, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
            {n(r.value)}
            {r.note && <span style={{ color: TEXT_MUTED, fontSize: "0.72rem", marginLeft: 6 }}>{r.note}</span>}
          </span>
        </div>
      ))}
    </div>
  );
};

const DiaryStatsPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const diary = useDiary();
  const s = useMemo(() => diaryStats(diary.entries), [diary.entries]);
  const years = s.byYear.map((y) => y.year);
  const [year, setYear] = useState<string | null>(null);
  const shownYear = year ?? years[years.length - 1] ?? null;
  const months = shownYear ? s.monthDays.get(shownYear) ?? [] : [];
  const monthMax = Math.max(1, ...months);
  const card: React.CSSProperties = { ...cardStyle, marginBottom: 0 };

  return (
    <div style={outerStyle}>
      <SectionHeader title="分析" onBack={onBack} backLabel="日々" />
      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, display: "flex", flexDirection: "column", gap: 12 }}>
          {diary.error && <p style={errorTextStyle}>{diary.error}</p>}
          {!diary.loaded ? (
            <p style={emptyStateStyle}>読み込み中…</p>
          ) : s.entries === 0 ? (
            <p style={emptyStateStyle}>まだ日記がありません</p>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                <Big label="日記" value={s.entries} unit="件" />
                <Big label="文字" value={s.chars} unit="字" />
                <Big label="写真" value={s.photos} unit="枚" />
                <Big label="タグ" value={s.tags} unit="種類" />
              </div>

              <div style={card}>
                <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "6px 14px", fontSize: "0.85rem" }}>
                  <span style={{ color: TEXT_MUTED }}>書いた日</span>
                  <span style={{ color: TEXT_MAIN }}>{n(s.days)}日{s.first && s.last ? `（${ymd(s.first)}〜${ymd(s.last)}）` : ""}</span>
                  <span style={{ color: TEXT_MUTED }}>1件の平均</span>
                  <span style={{ color: TEXT_MAIN }}>{n(s.avgChars)}字</span>
                  {s.longest && (
                    <>
                      <span style={{ color: TEXT_MUTED }}>いちばん長い日</span>
                      <span style={{ color: TEXT_MAIN }}>{ymd(s.longest.date)}（{n(s.longest.chars)}字）</span>
                    </>
                  )}
                  <span style={{ color: TEXT_MUTED }}>書いた場所</span>
                  <span style={{ color: TEXT_MAIN }}>{n(s.places)}か所</span>
                </div>
              </div>

              <div style={card}>
                <span style={cardLabelStyle}>年ごと（件数・文字）</span>
                <Bars rows={[...s.byYear].reverse().map((y) => ({ name: `${y.year}年`, value: y.entries, note: `${n(y.chars)}字` }))} />
              </div>

              {shownYear && (
                <div style={card}>
                  <span style={cardLabelStyle}>月ごとの書いた日数</span>
                  <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 4 }}>
                    {[...years].reverse().map((y) => (
                      <button key={y} type="button" onClick={() => setYear(y)} style={{ ...chipStyle(y === shownYear), flexShrink: 0 }}>
                        {y}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 4, alignItems: "end", height: 110 }}>
                    {months.map((v, i) => (
                      <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 3 }}>
                        <span style={{ fontSize: "0.6rem", color: TEXT_MUTED }}>{v || ""}</span>
                        <span style={{ width: "70%", height: `${(v / monthMax) * 70}%`, minHeight: v ? 3 : 0, background: ACCENT, borderRadius: 3 }} />
                      </div>
                    ))}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 4, marginTop: 4 }}>
                    {months.map((_, i) => (
                      <span key={i} style={{ fontSize: "0.62rem", color: TEXT_MUTED, textAlign: "center" }}>{i + 1}</span>
                    ))}
                  </div>
                </div>
              )}

              {s.topTags.length > 0 && (
                <div style={card}>
                  <span style={cardLabelStyle}>よく使うタグ</span>
                  <Bars rows={s.topTags.map((t) => ({ name: `#${t.name}`, value: t.count }))} />
                </div>
              )}

              {s.topPlaces.length > 0 && (
                <div style={card}>
                  <span style={cardLabelStyle}>よく書いた場所</span>
                  <Bars rows={s.topPlaces.map((p) => ({ name: p.name, value: p.count }))} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DiaryStatsPage;
