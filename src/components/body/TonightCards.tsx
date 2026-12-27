// src/components/body/TonightCards.tsx — 分析のいちばん上：今夜の一手（とこの7晩）・調子の差・この7日
//
// 計算は domain/tonight.ts。スマホの多い少ないは責めない（色も言葉も付けない）。
import React from "react";
import { RATING_LABELS, SLEEP_TARGET_MIN, bedtimesOf, formatBedtime, formatMinutes, shiftDate, weekCompare, type BodyDay } from "../../domain/body";
import { FEW, bedLimit, moodGroups, moodSleepGap, sevenNights, tonightOf, weekPhone, type MoodGroup } from "../../domain/tonight";
import { useText, type PhoneMap } from "../../domain/phone";
import type { SleepGoal } from "../../domain/sleepScore";
import type { RatingMap } from "../../infrastructure/bodyRemote";
import { cardStyle, LINE, LINE_2, OK_COLOR, SURFACE, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY, WEEK } from "./charts";
import { PHONE_HINT } from "./PhoneCard";

type Props = { days: BodyDay[]; ratings: RatingMap; phone: PhoneMap; goal: SleepGoal; today: string };

const card: React.CSSProperties = { ...cardStyle, marginBottom: 0 };
const small: React.CSSProperties = { fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.6 };
const body: React.CSSProperties = { fontSize: "0.86rem", color: TEXT_SUB, lineHeight: 1.75 };
const Title: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>{children}</div>;

const TonightCard: React.FC<Props> = ({ days, phone, goal, today }) => {
  const limit = bedLimit(goal);
  const t = tonightOf(days, phone, limit, today);
  const nights = sevenNights(days, limit, today);
  const before = sevenNights(days, limit, shiftDate(today, -7));
  const known = nights.filter((n) => n.min !== null).length;
  const by = formatBedtime(limit);
  const [big, why] =
    t.kind === "bed"
      ? [`${by}までに寝る`, `この7日は、平均${formatBedtime(t.avg)}に寝てる。${t.wake !== null && t.sleepMin !== null && t.sleepMin > 0 ? `${by}に寝て、いつもの${formatBedtime(t.wake)}ごろに起きると、${useText(Math.round(t.sleepMin / 5) * 5)}くらい眠れる。` : ""}`]
      : t.kind === "phone"
        ? [`寝る前のスマホは${t.under}分まで`, `寝る時刻は足りてる。寝る前1時間のスマホが短かった晩は、長かった晩より${useText(Math.round(t.gain))}長く寝てる。`]
        : t.kind === "keep"
          ? ["いつもどおりでいい", `この7日は、${t.n}日のうち${t.ok}日が${by}までに寝てる。`]
          : [`まずは${by}までに寝る`, `あと${t.left}日分の睡眠の記録がたまると、記録から選んで出す。`];
  return (
    <div style={card}>
      <Title>今夜の一手</Title>
      <div style={{ marginTop: 8, fontSize: "1.45rem", fontWeight: 600, lineHeight: 1.4, color: TEXT_MAIN }}>{big}</div>
      <div style={{ ...body, marginTop: 6 }}>{why}</div>

      <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: "0.8rem", color: TEXT_SUB }}><span style={{ color: TEXT_MUTED }}>今週の目標　</span>{by}までに寝た日</span>
          <span style={{ whiteSpace: "nowrap" }}>
            <strong style={{ fontSize: "1.3rem", color: TEXT_MAIN }}>{nights.filter((n) => n.ok).length}</strong>
            <span style={{ fontSize: "0.86rem", color: TEXT_MUTED }}> / 7</span>
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", marginTop: 10, textAlign: "center" }}>
          {nights.map((n, i) => {
            const [y, m, d] = shiftDate(n.date, -1).split("-").map(Number);
            return (
              <div key={n.date} role="img" aria-label={`${m}月${d}日の夜 ${n.min === null ? "記録なし" : `${formatBedtime(n.min)}に寝た`}`}>
                <div style={{ fontSize: "0.66rem", color: TEXT_MUTED }}>{i === 6 ? "昨夜" : WEEK[new Date(y, m - 1, d).getDay()]}</div>
                <div style={{ width: 22, height: 22, margin: "5px auto", boxSizing: "border-box", borderRadius: 99, display: "grid", placeItems: "center", background: n.ok ? OK_COLOR : "transparent", border: n.ok ? "none" : `1.5px ${n.min === null ? "dashed" : "solid"} ${n.min === null ? LINE_2 : TEXT_MUTED}` }}>
                  {n.ok && (
                    <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke={SURFACE} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </div>
                <div style={{ fontSize: "0.62rem", color: n.ok ? TEXT_MAIN : TEXT_MUTED, whiteSpace: "nowrap" }}>{n.min === null ? "–" : formatBedtime(n.min)}</div>
              </div>
            );
          })}
        </div>
        {known > 0 && before.some((n) => n.min !== null) && <div style={{ ...small, marginTop: 10 }}>その前の7日は {before.filter((n) => n.ok).length}日</div>}
      </div>
    </div>
  );
};

/** 睡眠の長さを、1日1つの点で横に並べる。縦の棒は平均 */
const Strip: React.FC<{ groups: MoodGroup[] }> = ({ groups }) => {
  const all = groups.flatMap((g) => g.sleeps);
  const lo = Math.min(300, Math.floor(Math.min(...all) / 60) * 60);
  const hi = Math.max(540, Math.ceil(Math.max(...all) / 60) * 60);
  const x = (v: number): string => `${((v - lo) / (hi - lo)) * 100}%`;
  const row: React.CSSProperties = { display: "grid", gridTemplateColumns: "3.4rem minmax(0, 1fr) 2.6rem", gap: 10, alignItems: "center" };
  return (
    <div>
      {groups.map((g) => (
        <div key={g.rating} style={row}>
          <span style={{ fontSize: "0.78rem", color: TEXT_SUB }}>{RATING_LABELS[g.rating]}</span>
          <div aria-hidden="true" style={{ position: "relative", height: 30 }}>
            <span style={{ position: "absolute", left: 0, right: 0, top: 15, height: 1, background: LINE }} />
            <span style={{ position: "absolute", left: x(SLEEP_TARGET_MIN), top: 0, bottom: 0, width: 1, background: OK_COLOR, opacity: 0.6 }} />
            {g.sleeps.map((v, i) => (
              <span key={i} style={{ position: "absolute", left: x(v), top: 11, width: 9, height: 9, marginLeft: -4.5, borderRadius: 99, background: ACCENT_BODY, opacity: 0.6 }} />
            ))}
            {g.sleep !== null && <span style={{ position: "absolute", left: x(g.sleep), top: 5, width: 3, height: 21, marginLeft: -1.5, borderRadius: 2, background: TEXT_MAIN, boxShadow: `0 0 0 2px ${SURFACE}` }} />}
          </div>
          <span style={{ fontSize: "0.95rem", textAlign: "right", color: TEXT_MAIN }}>{g.sleep === null ? "—" : formatMinutes(g.sleep)}</span>
        </div>
      ))}
      <div aria-hidden="true" style={{ ...row, fontSize: "0.62rem", color: TEXT_MUTED, marginTop: 2 }}>
        <span />
        <div style={{ position: "relative", height: 14 }}>
          <span style={{ position: "absolute", left: 0 }}>{lo / 60}時間</span>
          <span style={{ position: "absolute", left: x(SLEEP_TARGET_MIN), transform: "translateX(-50%)", color: OK_COLOR }}>7時間</span>
          <span style={{ position: "absolute", right: 0 }}>{hi / 60}時間</span>
        </div>
        <span style={{ textAlign: "right" }}>平均</span>
      </div>
    </div>
  );
};

const MoodCard: React.FC<Props> = ({ days, ratings, phone, today }) => {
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
      <Title>調子の差</Title>
      {!gap ? (
        <div style={{ ...body, marginTop: 8 }}>
          調子がちがう日が、それぞれ{FEW}日分たまると、何がちがったかを出す。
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
            <Strip groups={shown} />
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
  const count = (v: number): string => Math.round(v).toLocaleString("ja-JP");
  const row = (label: string, now: number | null, was: number | null, text: (v: number) => string, sign: (v: number) => string = text): [string, string, string] => {
    const diff = now === null || was === null ? null : Math.round(now) - Math.round(was);
    return [label, now === null ? "—" : text(now), diff === null ? "" : signed(diff, sign)];
  };
  const rows: [string, string, string][] = [
    row("睡眠", a.sleepAvg, b.sleepAvg, formatMinutes),
    row("寝た時刻", bed, bedBefore, formatBedtime, (v) => `${v}分`),
    ["スマホ", use.now ? formatMinutes(use.now.min) : "—", use.delta === null ? (use.now ? `${use.now.days}日分` : "") : signed(use.delta, formatMinutes)],
    row("歩数", a.stepsAvg, b.stepsAvg, count),
    ["調子", a.ratingAvg === null ? "—" : `${a.ratingAvg.toFixed(1)} / 3`, a.ratingAvg === null || b.ratingAvg === null ? "" : signed(Math.round((a.ratingAvg - b.ratingAvg) * 10) / 10, (v) => v.toFixed(1))],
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

const TonightCards: React.FC<Props> = (props) => (
  <>
    <TonightCard {...props} />
    <MoodCard {...props} />
    <WeekCard {...props} />
  </>
);

export default TonightCards;
