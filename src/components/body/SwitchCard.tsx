// src/components/body/SwitchCard.tsx — 分析：自分で名前を付けたスイッチの、オンの日とオフの日（計算は domain/switches.ts）
//
// 1つ1行。押すとくわしく。日数はいつも出し、少ないうちは数字を出さない。
import React, { useState } from "react";
import { formatMinutes, type BodyDay } from "../../domain/body";
import { compareSwitch, SWITCH_NEED, themesOn, type SwitchCompare, type SwitchRow, type SwitchRowKey } from "../../domain/switches";
import { daySwitchesQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { ACCENT, cardStyle, LINE, NUM, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import type { Ctx } from "./metrics";

const one = (v: number): string => v.toFixed(1);
type Look = { label: string; full?: string; unit?: string; text: (v: number) => string; gap: (v: number) => string; more: [string, string] };
const LEVEL: Pick<Look, "text" | "gap" | "more"> = { text: one, gap: one, more: ["高い", "低い"] };
const POINT: Pick<Look, "text" | "gap" | "more"> = { text: (v) => String(Math.round(v)), gap: (v) => `${v}点`, more: ["高い", "低い"] };
const LOOK: Record<SwitchRowKey, Look> = {
  mood: { label: "体調", unit: "3が良", ...LEVEL },
  day: { label: "一日", unit: "1〜4", ...LEVEL },
  condition: { label: "コンディション", ...POINT },
  sleep: { label: "睡眠", full: "その夜の睡眠", text: (v) => formatMinutes(Math.round(v)), gap: (v) => (v >= 60 ? `${Math.floor(v / 60)}時間${v % 60 ? `${v % 60}分` : ""}` : `${v}分`), more: ["長い", "短い"] },
  score: { label: "睡眠の点", full: "その夜の睡眠の点", ...POINT },
  nextMood: { label: "次の日の体調", unit: "3が良", ...LEVEL },
};
const GROUPS: { name: string; keys: SwitchRowKey[] }[] = [
  { name: "その日", keys: ["mood", "day", "condition"] },
  { name: "その夜から次の日", keys: ["sleep", "score", "nextMood"] },
];
/** 画面に見えている数字どうしの差（丸めてから引く） */
const gapOf = (r: SwitchRow): number => {
  const [a, b] = [r.on ?? 0, r.off ?? 0];
  return LOOK[r.key].text === one ? (Math.round(a * 10) - Math.round(b * 10)) / 10 : Math.round(a) - Math.round(b);
};
const gapText = (r: SwitchRow): string => `${LOOK[r.key].gap(Math.abs(gapOf(r)))}${LOOK[r.key].more[gapOf(r) > 0 ? 0 : 1]}`;
const headline = (c: SwitchCompare): string => (!c.ready ? "まだ分からない" : c.top === null ? "はっきりした差は、まだ無い" : `${LOOK[c.top.key].full ?? LOOK[c.top.key].label}が${gapText(c.top)}`);
const muted: React.CSSProperties = { fontSize: "0.7rem", lineHeight: 1.6, color: TEXT_MUTED };
const GRID: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 0.72fr) minmax(0, 0.72fr) minmax(0, 1.2fr)", gap: 8, alignItems: "baseline", textAlign: "right" };

const Detail: React.FC<{ c: SwitchCompare }> = ({ c }) =>
  !c.ready ? (
    <div style={{ ...muted, padding: "0 0 12px" }}>オンもオフも{SWITCH_NEED}日ずつたまると、くらべて出す</div>
  ) : (
    <div style={{ paddingBottom: 14 }}>
      {GROUPS.map((g, i) => (
        <div key={g.name} style={{ marginTop: i === 0 ? 0 : 12 }}>
          <div style={{ ...GRID, ...muted }}>
            <span style={{ textAlign: "left", color: TEXT_SUB, fontWeight: 600, whiteSpace: "nowrap" }}>{g.name}</span>
            <span>{i === 0 && "オン"}</span>
            <span>{i === 0 && "オフ"}</span>
            <span>{i === 0 && "ちがい"}</span>
          </div>
          {g.keys.map((k) => c.rows.find((r) => r.key === k)).map((r) => r && (
            <div key={r.key} style={{ ...GRID, padding: "6px 0" }}>
              <span style={{ textAlign: "left", fontSize: "0.78rem", lineHeight: 1.35, color: TEXT_SUB }}>
                {LOOK[r.key].label}
                {LOOK[r.key].unit && <span style={{ marginLeft: 5, fontSize: "0.64rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{LOOK[r.key].unit}</span>}
              </span>
              <span style={{ fontSize: "0.94rem", color: TEXT_MAIN, ...NUM }}>{r.on === null ? "—" : LOOK[r.key].text(r.on)}</span>
              <span style={{ fontSize: "0.94rem", color: TEXT_SUB, ...NUM }}>{r.off === null ? "—" : LOOK[r.key].text(r.off)}</span>
              <span style={{ fontSize: "0.74rem", color: r.state === "diff" ? ACCENT : TEXT_MUTED, fontWeight: r.state === "diff" ? 600 : 400 }}>{r.state === "few" ? "まだ" : r.state === "same" ? "ほぼ同じ" : r.state === "vague" ? "あいまい" : gapText(r)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );

const SwitchCard: React.FC<{ days: BodyDay[]; ctx: Ctx; today: string }> = ({ days, ctx, today }) => {
  const { data } = useLive(daySwitchesQ);
  const [open, setOpen] = useState<number | null>(null);
  const themes = data ? themesOn(data, today) : [];
  if (!data || themes.length === 0) return null;
  const sleep = new Map(days.map((d) => [d.date, d.sleepMin || null])); // 0分は、付けて寝なかった日
  const facts = {
    mood: (d: string) => ctx.ratings[d] ?? null,
    day: (d: string) => ctx.dayRatings[d] ?? null,
    condition: (d: string) => (ctx.conditions[d]?.open ? null : (ctx.conditions[d]?.total ?? null)), // 途中の日は入れない
    sleep: (d: string) => sleep.get(d) ?? null,
    score: (d: string) => ctx.scores[d]?.total ?? null,
  };
  return (
    <div style={{ ...cardStyle, marginBottom: 0, paddingBottom: 12 }}>
      <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600, marginBottom: 6 }}>オンの日とオフの日</div>
      {themes.map((t, i) => {
        const c = compareSwitch(data, t.id, facts, today);
        const wide = open === t.id;
        return (
          <div key={t.id} style={{ borderTop: i === 0 ? undefined : `1px solid ${LINE}` }}>
            <button type="button" aria-expanded={wide} aria-label={`${t.name}：${headline(c)}。オン${c.on}日、オフ${c.off}日`} onClick={() => setOpen(wide ? null : t.id)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "11px 0", background: "transparent", border: "none", textAlign: "left" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: "0.74rem", lineHeight: 1.5, color: TEXT_SUB }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</span>
                  <span style={{ flexShrink: 0, color: TEXT_MUTED, fontVariantNumeric: "tabular-nums" }}>オン {c.on}日・オフ {c.off}日</span>
                </span>
                <span style={{ display: "block", marginTop: 1, fontSize: "0.9rem", lineHeight: 1.4, color: c.top ? TEXT_MAIN : TEXT_SUB, fontWeight: c.top ? 600 : 400 }}>{headline(c)}</span>
              </span>
              <span aria-hidden style={{ color: TEXT_MUTED, fontSize: "0.9rem", transform: wide ? "rotate(90deg)" : undefined }}>›</span>
            </button>
            {wide && <Detail c={c} />}
          </div>
        );
      })}
      <div style={{ ...muted, marginTop: 4, paddingTop: 10, borderTop: `1px solid ${LINE}` }}>オフは、体調か一日をつけた日だけ。ほかのスイッチと重なる日もあるので、そのせいとは限らない</div>
    </div>
  );
};

export default SwitchCard;
