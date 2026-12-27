// src/components/body/AnalysisCards.tsx — 分析のいちばん上：体調の差・この7日
//
// 計算は domain/analysis.ts。スマホの多い少ないは責めない（色も言葉も付けない）。
import React from "react";
import { RATING_LABELS, bedtimesOf, formatBedtime, formatMinutes, shiftDate, weekCompare, type BodyDay } from "../../domain/body";
import { FEW, moodGroups, moodSleepGap, weekPhone, type MoodGroup } from "../../domain/analysis";
import { useText, type PhoneMap } from "../../domain/phone";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { cardStyle, LINE, OK_COLOR, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, SOLID } from "../uiStyles";
import { ACCENT_BODY } from "./charts";
import { PHONE_HINT } from "./PhoneCard";

type Props = { days: BodyDay[]; ratings: RatingMap; phone: PhoneMap; target: number; today: string };

const card: React.CSSProperties = { ...cardStyle, marginBottom: 0 };
const small: React.CSSProperties = { fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.6 };
const body: React.CSSProperties = { fontSize: "0.86rem", color: TEXT_SUB, lineHeight: 1.75 };
const Title: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>{children}</div>;

/** 睡眠の長さを、1日1つの点で横に並べる。縦の棒は平均 */
const Strip: React.FC<{ groups: MoodGroup[]; target: number }> = ({ groups, target }) => {
  const all = groups.flatMap((g) => g.sleeps);
  const lo = Math.min(300, Math.floor(Math.min(...all, target - 60) / 60) * 60);
  const hi = Math.max(540, Math.ceil(Math.max(...all, target + 60) / 60) * 60);
  const x = (v: number): string => `${((v - lo) / (hi - lo)) * 100}%`;
  const row: React.CSSProperties = { display: "grid", gridTemplateColumns: "3.4rem minmax(0, 1fr) 2.6rem", gap: 10, alignItems: "center" };
  return (
    <div>
      {groups.map((g) => (
        <div key={g.rating} style={row}>
          <span style={{ fontSize: "0.78rem", color: TEXT_SUB }}>{RATING_LABELS[g.rating]}</span>
          <div aria-hidden="true" style={{ position: "relative", height: 30 }}>
            <span style={{ position: "absolute", left: 0, right: 0, top: 15, height: 1, background: LINE }} />
            <span style={{ position: "absolute", left: x(target), top: 0, bottom: 0, width: 1, background: OK_COLOR, opacity: 0.6 }} />
            {g.sleeps.map((v, i) => (
              <span key={i} style={{ position: "absolute", left: x(v), top: 11, width: 9, height: 9, marginLeft: -4.5, borderRadius: 99, background: ACCENT_BODY, opacity: 0.6 }} />
            ))}
            {g.sleep !== null && <span style={{ position: "absolute", left: x(g.sleep), top: 5, width: 3, height: 21, marginLeft: -1.5, borderRadius: 2, background: TEXT_MAIN, boxShadow: `0 0 0 2px ${SOLID}` }} />}
          </div>
          <span style={{ fontSize: "0.95rem", textAlign: "right", color: TEXT_MAIN }}>{g.sleep === null ? "—" : formatMinutes(g.sleep)}</span>
        </div>
      ))}
      <div aria-hidden="true" style={{ ...row, fontSize: "0.62rem", color: TEXT_MUTED, marginTop: 2 }}>
        <span />
        <div style={{ position: "relative", height: 14 }}>
          <span style={{ position: "absolute", left: 0 }}>{lo / 60}時間</span>
          <span style={{ position: "absolute", left: x(target), transform: "translateX(-50%)", color: OK_COLOR }}>{formatMinutes(target)}</span>
          {hi - target > 90 && <span style={{ position: "absolute", right: 0 }}>{hi / 60}時間</span>}
        </div>
        <span style={{ textAlign: "right" }}>平均</span>
      </div>
    </div>
  );
};

const MoodCard: React.FC<Props> = ({ days, ratings, phone, target, today }) => {
  const from = shiftDate(today, -29);
  const all = moodGroups(days.filter((d) => d.date >= from && d.date <= today), (d) => ratings[d] ?? null, phone);
  const gap = moodSleepGap(all);
  const shown = all.filter((g) => g.sleep !== null);
  const total = all.reduce((a, g) => a + g.n, 0);
  const counts = all.filter((g) => g.n > 0).map((g) => `${RATING_LABELS[g.rating]} ${g.n}日`).join("・");
  const table: { label: string; of: (g: MoodGroup) => string }[] = [
    { label: "寝た時刻", of: (g) => (g.bed === null ? "—" : formatBedtime(g.bed)) },
    { label: "寝る前1時間のスマホ", of: (g) => (g.bedPhone === null ? "—" : `${Math.round(g.bedPhone)}分`) },
  ];
  return (
    <div style={card}>
      <Title>体調の差</Title>
      {!gap ? (
        <div style={{ ...body, marginTop: 8 }}>
          体調がちがう日が、それぞれ{FEW}日分たまると、何がちがったかを出す。
          <div style={small}>この30日：{counts || "まだ付けた日がない"}</div>
        </div>
      ) : (
        <>
          <div style={{ marginTop: 8, fontSize: "1rem", lineHeight: 1.65, color: TEXT_MAIN }}>
            {gap.clear
              ? `「${RATING_LABELS[gap.good.rating]}」の日は、「${RATING_LABELS[gap.bad.rating]}」の日より${useText(Math.round(Math.abs(gap.diff)))}${gap.diff > 0 ? "長く" : "短く"}寝てた。`
              : `「${RATING_LABELS[gap.good.rating]}」の日と「${RATING_LABELS[gap.bad.rating]}」の日で、睡眠の長さはほとんど同じ。`}
          </div>
          <div style={{ marginTop: 10 }}>
            <Strip groups={shown} target={target} />
          </div>
          <div style={{ marginTop: 12, borderTop: `1px solid ${LINE}` }}>
            <div style={{ display: "grid", gridTemplateColumns: `minmax(0, 1fr) repeat(${shown.length}, 3.6rem)`, gap: "0 6px" }}>
              <span />
              {shown.map((g) => (
                <span key={g.rating} style={{ ...small, textAlign: "right", paddingTop: 9 }}>
                  {RATING_LABELS[g.rating]}
                </span>
              ))}
              {table.map((r) => (
                <React.Fragment key={r.label}>
                  <span style={{ fontSize: "0.8rem", color: TEXT_MUTED, padding: "6px 0" }}>{r.label}</span>
                  {shown.map((g) => (
                    <span key={g.rating} style={{ textAlign: "right", fontSize: "0.92rem", color: TEXT_MAIN, padding: "6px 0" }}>
                      {r.of(g)}
                    </span>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>
          <div style={{ ...small, marginTop: 8 }}>
            この30日：{counts}。{total < 20 ? `まだ${total}日分の目安。` : "そう見えるというだけで、理由とは限らない。"}
          </div>
        </>
      )}
    </div>
  );
};

const signed = (v: number, text: (x: number) => string): string => (v === 0 ? "同じ" : `${v > 0 ? "+" : "−"}${text(Math.abs(v))}`);

const WeekCard: React.FC<Props> = ({ days, ratings, phone, today }) => {
  const { thisWeek: a, lastWeek: b } = weekCompare(days, (d) => ratings[d] ?? null, today);
  const bedAvg = (to: string): number | null => {
    const list = bedtimesOf(days.filter((d) => d.date > shiftDate(to, -7) && d.date <= to));
    return list.length === 0 ? null : list.reduce((s, x) => s + x.min, 0) / list.length;
  };
  const [bed, bedBefore] = [bedAvg(today), bedAvg(shiftDate(today, -7))];
  const use = weekPhone(phone, today);
  const row = (label: string, now: number | null, was: number | null, text: (v: number) => string, sign: (v: number) => string = text): [string, string, string] => {
    const diff = now === null || was === null ? null : Math.round(now) - Math.round(was);
    return [label, now === null ? "—" : text(now), diff === null ? "" : signed(diff, sign)];
  };
  const rows: [string, string, string][] = [
    row("睡眠", a.sleepAvg, b.sleepAvg, formatMinutes),
    row("寝た時刻", bed, bedBefore, formatBedtime, (v) => `${v}分`),
    ["スマホ", use.now ? formatMinutes(use.now.min) : "—", use.delta === null ? (use.now ? `${use.now.days}日分` : "") : signed(use.delta, formatMinutes)],
    ["体調", a.ratingAvg === null ? "—" : `${a.ratingAvg.toFixed(1)} / 3`, a.ratingAvg === null || b.ratingAvg === null ? "" : signed(Math.round((a.ratingAvg - b.ratingAvg) * 10) / 10, (v) => v.toFixed(1))],
  ];
  const compared = rows.some(([, , diff]) => diff !== "");
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <Title>この7日の平均</Title>
        {compared && <span style={small}>右は前の7日との差</span>}
      </div>
      <div style={{ marginTop: 6 }}>
        {rows.map(([label, value, diff], i) => (
          <div key={label} style={{ display: "grid", gridTemplateColumns: compared ? "minmax(0, 1fr) auto 4.6rem" : "minmax(0, 1fr) auto 0", gap: 8, alignItems: "baseline", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${LINE}` }}>
            <span style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>{label}</span>
            <span style={{ fontSize: "0.95rem", color: TEXT_MAIN }}>{value}</span>
            <span style={{ textAlign: "right", fontSize: "0.76rem", color: TEXT_SUB }}>{diff}</span>
          </div>
        ))}
      </div>
      {Object.keys(phone).length === 0 && <div style={small}>スマホは、{PHONE_HINT}。</div>}
    </div>
  );
};

const AnalysisCards: React.FC<Props> = (props) => (
  <>
    <MoodCard {...props} />
    <WeekCard {...props} />
  </>
);

export default AnalysisCards;
