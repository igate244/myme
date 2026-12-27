// src/components/body/TodayPage.tsx — からだの「今日」：選んだ日の、体調・一日・睡眠・スマホ・活動を1枚で見る
//
// 前は「すべて・睡眠・活動・調子（体調）」の4つのタブに分かれていた。1ページにして、くわしい分はその場で開く（2026-12-27）。推移は「推移」にだけ置く。
import React, { useState } from "react";
import { RATING_LABELS, formatClock, workoutName, type BodyDay } from "../../domain/body";
import { DAY_LEVELS } from "../../domain/dayRating";
import { phoneBeforeBed, phoneUntil, useText } from "../../domain/phone";
import { cardStyle, choice, LINE_2, NUM, pickedGold, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { ACCENT_BODY, StageBar, sleepText } from "./charts";
import { ConditionCard } from "./ConditionCard";
import { metricOf, type Ctx } from "./metrics";
import { PHONE_HINT } from "./PhoneCard";
import { ScoreCard } from "./SleepScoreCard";
import { SleepTimeline } from "./SleepTimeline";

const pickButton = (on: boolean): React.CSSProperties => ({ all: "unset", boxSizing: "border-box", textAlign: "center", padding: "9px 0", borderRadius: 99, fontSize: "min(0.84rem, 3.8vw)", whiteSpace: "nowrap", fontWeight: on ? 600 : 400, cursor: "pointer", fontFamily: "inherit", color: TEXT_SUB, ...choice, ...(on ? pickedGold : {}) });

/** 名前の幅をそろえて、体調と一日のボタンの始まりを合わせる */
const PICK_NAME: React.CSSProperties = { width: "2.1rem", fontSize: "0.8rem", color: TEXT_MUTED, whiteSpace: "nowrap" };

/** その日の体調（良・並・悪）。もう一度押すと消える */
export const RatingRow: React.FC<{ rating: number | null; onChange: (r: number | null) => void }> = ({ rating, onChange }) => (
  <div role="group" aria-label="この日の体調" style={{ display: "grid", gridTemplateColumns: "auto repeat(3, minmax(0, 1fr))", gap: 6, alignItems: "center", marginTop: 8 }}>
    <span style={PICK_NAME}>体調</span>
    {[3, 2, 1].map((n) => (
      <button key={n} type="button" aria-pressed={rating === n} aria-label={`体調 ${RATING_LABELS[n]}`} onClick={() => onChange(rating === n ? null : n)} style={pickButton(rating === n)}>
        {RATING_LABELS[n]}
      </button>
    ))}
  </div>
);

/** その一日の総評（1〜4）。middle＝5段階の頃のまん中（3）のまま、押し直していない日 */
export const DayRatingRow: React.FC<{ rating: number | null; middle: boolean; onChange: (r: number | null) => void }> = ({ rating, middle, onChange }) => (
  <>
    <div role="group" aria-label="この日の一日" style={{ display: "grid", gridTemplateColumns: "auto repeat(4, minmax(0, 1fr))", gap: 6, alignItems: "center", marginTop: 8 }}>
      <span style={PICK_NAME}>一日</span>
      {DAY_LEVELS.map((n) => (
        <button key={n} type="button" aria-pressed={rating === n} aria-label={`一日 ${n}`} onClick={() => onChange(rating === n ? null : n)} style={pickButton(rating === n)}>
          {n}
        </button>
      ))}
    </div>
    {middle && <div style={{ marginTop: 6, fontSize: "0.72rem", color: TEXT_MUTED, textAlign: "right" }}>前の付け方では 3 / 5</div>}
  </>
);

const Block: React.FC<{ title: string; value: string; side?: React.ReactNode; sub?: string; open?: boolean; onToggle?: () => void; children?: React.ReactNode }> = ({ title, value, side, sub, open, onToggle, children }) => (
  <div style={{ ...cardStyle, marginBottom: 0, padding: "14px 18px 18px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 32 }}>
      <span style={{ fontSize: "0.8rem", color: TEXT_SUB, fontWeight: 600 }}>{title}</span>
      {onToggle && (
        <button type="button" aria-expanded={open} aria-label={`${title}を${open ? "閉じる" : "くわしく"}`} onClick={onToggle} style={{ background: "transparent", border: "none", padding: "8px 0 8px 14px", fontSize: "0.76rem", color: ACCENT_BODY, fontFamily: "inherit" }}>
          {open ? "閉じる" : "くわしく"}
        </button>
      )}
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
      <span style={{ fontSize: "2.3rem", ...NUM, lineHeight: 1.15, color: value === "—" ? TEXT_MUTED : TEXT_MAIN }}>{value}</span>
      {side}
    </div>
    {sub && <div style={{ marginTop: 4, fontSize: "0.78rem", color: TEXT_SUB, lineHeight: 1.6 }}>{sub}</div>}
    {children}
  </div>
);

const TodayPage: React.FC<{ day: BodyDay; ctx: Ctx; phoneFailed: boolean; first: "sleep" | "phone" | null }> = ({ day, ctx, phoneFailed, first }) => {
  const [open, setOpen] = useState<"sleep" | "phone" | null>(first);
  const toggle = (k: "sleep" | "phone") => (): void => setOpen(open === k ? null : k);
  const score = ctx.scores[day.date];
  const room = ctx.room[day.date];
  const phone = ctx.phone[day.date];
  const bedPhone = phoneBeforeBed(day, phone);
  const deep = metricOf("deepPct").value(day, ctx);
  const apps = phone ? (open === "phone" ? phone.apps : phone.apps.slice(0, 3)) : [];
  const vitals = [
    { label: "心拍", value: day.hrSleepAvg == null ? "—" : String(Math.round(day.hrSleepAvg)), unit: "" },
    { label: "血中酸素", value: day.spo2Avg === null ? "—" : String(Math.round(day.spo2Avg)), unit: "%" },
    { label: "室温", value: room ? room.tempAvg.toFixed(1) : "—", unit: "℃" },
    { label: "湿度", value: room ? String(Math.round(room.humAvg)) : "—", unit: "%" },
  ];
  const cells = (list: { label: string; value: string; unit: string }[]): React.ReactNode => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))`, gap: 8 }}>
      {list.map((x) => (
        <div key={x.label} style={{ minWidth: 0 }}>
          <div style={{ fontSize: "0.68rem", color: TEXT_MUTED, whiteSpace: "nowrap" }}>{x.label}</div>
          <div style={{ marginTop: 3, fontSize: "1.15rem", fontWeight: 400, fontVariantNumeric: "tabular-nums", color: x.value === "—" ? TEXT_MUTED : TEXT_MAIN, whiteSpace: "nowrap" }}>
            {x.value}
            {x.value !== "—" && x.unit && <span style={{ fontSize: "0.68rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 2 }}>{x.unit}</span>}
          </div>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <ConditionCard condition={ctx.conditions[day.date]} phone={ctx.phone} skip={ctx.skip} />
      {/* 点は、開いている間はすぐ下の輪のまん中に出るので、ここには出さない（同じ数字を2つ並べない） */}
      <Block
        title="睡眠"
        value={sleepText(day)}
        side={score?.total == null || open === "sleep" ? undefined : <span style={{ fontSize: "1.7rem", ...NUM, color: ACCENT_BODY, whiteSpace: "nowrap" }}>{score.total}<span style={{ fontSize: "0.74rem", fontWeight: 400, color: TEXT_MUTED, marginLeft: 3 }}>点</span></span>}
        sub={day.sleepStartMs === null ? undefined : `${formatClock(day.sleepStartMs)} 〜 ${formatClock(day.sleepEndMs)}${deep === null ? "" : `　深い睡眠 ${Math.round(deep)}%`}`}
        open={open === "sleep"}
        onToggle={day.sleepMin === null ? undefined : toggle("sleep")}
      >
        <StageBar day={day} />
      </Block>
      {open === "sleep" && day.sleepMin !== null && (
        <>
          <ScoreCard score={score} bedPhone={bedPhone} />
          <SleepTimeline day={day} samples={ctx.samples} />
          <div style={{ ...cardStyle, marginBottom: 0, padding: "15px 18px" }}>{cells(vitals)}</div>
        </>
      )}
      <Block
        title="スマホ"
        value={phone?.totalMin == null ? "—" : `${Math.floor(phone.totalMin / 60)}:${String(Math.round(phone.totalMin) % 60).padStart(2, "0")}`}
        side={bedPhone === null ? undefined : <span style={{ fontSize: "0.78rem", color: TEXT_SUB, whiteSpace: "nowrap" }}>寝る前1時間 {useText(bedPhone)}</span>}
        sub={phone ? phoneUntil(phone) || undefined : phoneFailed ? "読み込めなかった。電波の良いところで開き直してみて" : Object.keys(ctx.phone).length === 0 ? PHONE_HINT : undefined}
        open={open === "phone"}
        onToggle={phone && phone.apps.length > 3 ? toggle("phone") : undefined}
      >
        {apps.map((a) => (
          <div key={a.name} style={{ marginTop: 11 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: "0.84rem", color: TEXT_MAIN }}>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
              <span style={{ whiteSpace: "nowrap", color: TEXT_SUB }}>{useText(a.min)}</span>
            </div>
            <div style={{ height: 2, borderRadius: 2, background: LINE_2, marginTop: 5, overflow: "hidden" }}>
              <div style={{ height: 2, width: `${(a.min / apps[0].min) * 100}%`, background: ACCENT_BODY, opacity: 0.85 }} />
            </div>
          </div>
        ))}
      </Block>
      <div style={{ ...cardStyle, marginBottom: 0, padding: "15px 18px" }}>
        {cells([
          { label: "活動カロリー", value: day.kcalActive == null ? "—" : day.kcalActive.toLocaleString("ja-JP"), unit: "kcal" },
          { label: "運動", value: day.workouts.length === 0 ? "—" : `${day.workouts.length}`, unit: "回" },
        ])}
        {day.workouts.map((w) => (
          <div key={`${w.startMs}-${w.type}`} style={{ marginTop: 8, fontSize: "0.8rem", color: TEXT_SUB }}>
            {workoutName(w.type)}　{formatClock(w.startMs)}〜{formatClock(w.endMs)}
            {w.distanceM !== null && w.distanceM > 0 ? `　${(w.distanceM / 1000).toFixed(1)}km` : ""}
          </div>
        ))}
      </div>
    </>
  );
};

export default TodayPage;
