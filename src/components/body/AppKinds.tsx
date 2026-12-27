// src/components/body/AppKinds.tsx — からだの「今日」のスマホ：むだ・数えない・まだ分からないの内訳と、アプリごとの分け方
import React, { useState } from "react";
import { appChoices, kindOf, splitPhone, type AppKind, type PhoneSkip } from "../../domain/appKind";
import { formatMinutes } from "../../domain/body";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { useText, type PhoneDay, type PhoneMap } from "../../domain/phone";
import { useSaving } from "../../store/useSaving";
import { choice, errorTextStyle, LINE, LINE_2, soft, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

const COLOR = { waste: "#dc8f72", fine: "#7fbf9a", unknown: "#cdbfa8", rest: "#5b5650" };
const NAME = { waste: "むだ", fine: "数えない", unknown: "どっち？", rest: "そのほか" };

/** 1日の合計を、分け方ごとの帯で */
export const KindBar: React.FC<{ day: PhoneDay; skip: PhoneSkip }> = ({ day, skip }) => {
  const s = splitPhone(day, skip);
  if (s === null) return null;
  const parts = (["waste", "fine", "unknown", "rest"] as const).filter((k) => s[k] > 0);
  if (parts.length === 0) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div aria-hidden="true" style={{ display: "flex", height: 8, borderRadius: 99, overflow: "hidden", gap: 2 }}>
        {parts.map((k) => <div key={k} style={{ flex: `${s[k]} 1 0`, background: COLOR[k] }} />)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 8, fontSize: "0.74rem", color: TEXT_SUB }}>
        {parts.map((k) => (
          <span key={k} style={{ whiteSpace: "nowrap" }}>
            <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: COLOR[k], marginRight: 5 }} />
            {NAME[k]} {formatMinutes(s[k])}
          </span>
        ))}
      </div>
    </div>
  );
};

/** アプリ1つ。押すとすぐ変わる（前の日の輪と点も計算し直す） */
const AppRow: React.FC<{ name: string; min?: number; skip: PhoneSkip; onPick: (kind: AppKind) => void }> = ({ name, min, skip, onPick }) => {
  const kind = kindOf(name, skip);
  return (
    <div role="group" aria-label={`${name}の分け方`} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 46, borderTop: `1px solid ${LINE}`, fontSize: "0.84rem" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: TEXT_MAIN }}>{name}</span>
        {(min !== undefined || kind === null) && (
          <span style={{ display: "block", marginTop: 1, fontSize: "0.72rem", color: TEXT_MUTED }}>
            {min !== undefined && useText(min)}
            {kind === null && <span style={{ display: "inline-block", marginLeft: min === undefined ? 0 : 8, color: COLOR.unknown }}>どっち？</span>}
          </span>
        )}
      </span>
      {(["waste", "fine"] as const).map((k) => (
        <button key={k} type="button" aria-pressed={kind === k} onClick={() => kind !== k && onPick(k)} style={{ ...choice, color: TEXT_SUB, ...(kind === k ? soft : {}), flexShrink: 0, minHeight: 36, padding: "0 11px", borderRadius: 99, fontSize: "0.76rem", whiteSpace: "nowrap" }}>
          {NAME[k]}
        </button>
      ))}
    </div>
  );
};

/** 閉じている間：よく使ったアプリ3つ。まだ分からないアプリがあれば、静かに1行 */
export const TopApps: React.FC<{ day: PhoneDay; skip: PhoneSkip; onOpen: () => void }> = ({ day, skip, onOpen }) => {
  const apps = day.apps.slice(0, 3);
  const unknown = day.apps.filter((a) => kindOf(a.name, skip) === null).length;
  return (
    <>
      {apps.map((a) => (
        <div key={a.name} style={{ marginTop: 11 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: "0.84rem", color: TEXT_MAIN }}>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
            <span style={{ whiteSpace: "nowrap", color: TEXT_SUB }}>{useText(a.min)}</span>
          </div>
          <div style={{ height: 2, borderRadius: 2, background: LINE_2, marginTop: 5, overflow: "hidden" }}>
            <div style={{ height: 2, width: `${(a.min / apps[0].min) * 100}%`, background: COLOR[kindOf(a.name, skip) ?? "unknown"], opacity: 0.85 }} />
          </div>
        </div>
      ))}
      {unknown > 0 && (
        <button type="button" onClick={onOpen} style={{ width: "100%", minHeight: 40, marginTop: 8, padding: 0, background: "transparent", border: "none", textAlign: "left", fontSize: "0.76rem", color: TEXT_MUTED }}>
          どっちか決めていないアプリ {unknown}つ ›
        </button>
      )}
    </>
  );
};

/** 開いた時：その日のアプリの分け方と、ほかの日に使ったアプリ */
export const AppKinds: React.FC<{ day?: PhoneDay; phone: PhoneMap; skip: PhoneSkip }> = ({ day, phone, skip }) => {
  const store = useLifeStore();
  const [more, setMore] = useState(false);
  const { error, run } = useSaving();
  const today = day?.apps ?? [];
  const others = appChoices(phone, skip).filter((n) => !today.some((a) => a.name === n));
  const pick = (name: string) => (kind: AppKind): void => void run(() => store.setAppKind(name, kind), "保存できなかった。もう一度押してみて");
  return (
    <div style={{ marginTop: 14 }}>
      {today.map((a) => <AppRow key={a.name} name={a.name} min={a.min} skip={skip} onPick={pick(a.name)} />)}
      {others.length > 0 && (
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} style={{ width: "100%", minHeight: 44, padding: 0, display: "flex", alignItems: "center", justifyContent: "space-between", background: "transparent", border: "none", borderTop: `1px solid ${LINE}`, fontSize: "0.8rem", color: TEXT_SUB }}>
          <span>ほかの日に使ったアプリ {others.length}つ</span>
          <span aria-hidden style={{ color: TEXT_MUTED, transform: more ? "rotate(90deg)" : undefined }}>›</span>
        </button>
      )}
      {more && others.map((n) => <AppRow key={n} name={n} skip={skip} onPick={pick(n)} />)}
      {error && <div role="alert" style={{ ...errorTextStyle, margin: "6px 0 0" }}>{error}</div>}
      <div style={{ marginTop: 8, fontSize: "0.72rem", lineHeight: 1.6, color: TEXT_MUTED }}>目標とくらべるのは「むだ」の時間だけ。分け方を変えると、前の日の輪と点も変わる</div>
    </div>
  );
};
