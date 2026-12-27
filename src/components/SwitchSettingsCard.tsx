// src/components/SwitchSettingsCard.tsx — 設定：日ごとのスイッチ4つの枠（domain/switches.ts）
//
// ほかの画面に出るのは印だけ。名前は書かなくてもいい。書いた名前もふだんは伏せて「名前を見る」の間だけ出す。名前の例は出さない。
import React, { useState } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { fixTheme, newTheme, oneMark, onCount, pastThemes, SLOTS, SWITCH_MARKS, themeAt, putTheme, type DaySwitches, type Theme } from "../domain/switches";
import { useToday } from "../hooks/useToday";
import { daySwitchesQ } from "../store/queries";
import { useLive } from "../store/useLive";
import { useSaving } from "../store/useSaving";
import { ACCENT, cardStyle, choice, errorTextStyle, inputStyle, LINE, LIT_TEXT, pickedGold, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "./uiStyles";

const link: React.CSSProperties = { padding: "10px 2px", background: "transparent", border: "none", fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap" };
const act: React.CSSProperties = { ...secondaryButtonStyle, width: "100%", textAlign: "left", padding: "10px 14px" };
const note: React.CSSProperties = { display: "block", marginTop: 2, fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED };
const hide = { WebkitTextSecurity: "disc" } as React.CSSProperties;
const Chip: React.FC<{ mark: string }> = ({ mark }) => (
  <span style={{ display: "grid", placeItems: "center", width: 28, height: 28, flexShrink: 0, boxSizing: "border-box", borderRadius: 9, fontSize: "0.86rem", fontWeight: 600, lineHeight: 1, ...(mark ? { background: ACCENT, color: LIT_TEXT } : { border: `1px dashed ${TEXT_MUTED}` }) }}>{mark}</span>
);
const Name: React.FC<{ theme: Theme; show: boolean }> = ({ theme, show }) => <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "0.84rem", color: TEXT_SUB }}>{!theme.name ? "" : show ? theme.name : "••••"}</span>;

const Edit: React.FC<{ theme: Theme | null; past: { theme: Theme; days: number }[]; show: boolean; onFix: (x: { mark: string; name: string }) => void; onNew: (x: { mark: string; name: string }) => void; onPut: (id: number) => void }> = ({ theme, past, show, onFix, onNew, onPut }) => {
  const [mark, setMark] = useState(theme?.mark ?? "");
  const [name, setName] = useState(theme?.name ?? "");
  const own = mark !== "" && !SWITCH_MARKS.includes(mark);
  const made = { mark, name: name.trim() };
  const changed = mark !== "" && (mark !== theme?.mark || made.name !== theme?.name);
  return (
    <div style={{ display: "grid", gap: 10, padding: "2px 0 16px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {SWITCH_MARKS.map((m) => (
          <button key={m} type="button" aria-pressed={mark === m} aria-label={`印 ${m}`} onClick={() => setMark(m)} style={{ width: 38, height: 40, padding: 0, borderRadius: 12, ...choice, color: TEXT_SUB, ...(mark === m ? pickedGold : {}), fontSize: "1rem", lineHeight: 1 }}>{m}</button>
        ))}
        <input aria-label="ほかの1文字" placeholder="1文字" value={own ? mark : ""} onChange={(e) => setMark(oneMark(own && e.target.value.length > mark.length ? e.target.value.replace(mark, "") : e.target.value))} autoComplete="off" style={{ ...inputStyle, width: 62, height: 40, padding: "0 4px", textAlign: "center", boxSizing: "border-box", ...(own ? pickedGold : {}) }} />
      </div>
      <input aria-label="名前" placeholder="名前（書かなくてもいい）" value={name} maxLength={60} autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, ...(show || !name ? {} : hide) }} />
      {theme === null ? (
        <button type="button" disabled={!mark} onClick={() => onNew(made)} style={{ ...act, opacity: mark ? 1 : 0.5 }}>この印で使う</button>
      ) : (
        <>
          <button type="button" disabled={!changed} onClick={() => onFix(made)} style={{ ...act, opacity: changed ? 1 : 0.5 }}>同じテーマのまま、直す<span style={note}>今までの記録がそのまま続く</span></button>
          <button type="button" disabled={!changed} onClick={() => onNew(made)} style={{ ...act, opacity: changed ? 1 : 0.5 }}>別のテーマに変える<span style={note}>前の記録は分けて残す。今日からは新しいテーマ</span></button>
        </>
      )}
      {past.length > 0 && (
        <div>
          <div style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>前のテーマに戻す</div>
          {past.map(({ theme: t, days }) => (
            <button key={t.id} type="button" aria-label={`前のテーマ ${t.mark} に戻す`} onClick={() => onPut(t.id)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "7px 0", background: "transparent", border: "none", textAlign: "left" }}>
              <Chip mark={t.mark} />
              <Name theme={t} show={show} />
              <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>オン {days}日</span>
            </button>
          ))}
        </div>
      )}
      {theme && <button type="button" onClick={() => onPut(0)} style={{ ...link, justifySelf: "start" }}>この枠を使わない（記録は残る）</button>}
    </div>
  );
};

const SwitchSettingsCard: React.FC = () => {
  const store = useLifeStore();
  const today = useToday();
  const { error, run } = useSaving();
  const { data } = useLive(daySwitchesQ);
  const [open, setOpen] = useState<number | null>(null);
  const [show, setShow] = useState(false);
  const save = (fn: (s: DaySwitches) => DaySwitches): void => void run(() => store.changeSwitches(fn)).then((ok) => ok && setOpen(null));
  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: "16px 16px 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 28 }}>
        <span style={{ color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem" }}>日ごとのスイッチ</span>
        {data?.themes.some((t) => t.name) && <button type="button" aria-pressed={show} onClick={() => setShow(!show)} style={{ ...link, margin: "-8px 0" }}>{show ? "名前を伏せる" : "名前を見る"}</button>}
      </div>
      <p style={{ margin: "4px 0 10px", fontSize: "0.78rem", lineHeight: 1.7, color: TEXT_SUB }}>4つまで、いつでも変えられる。ほかの画面に出るのは印だけ。AIには送らない。</p>
      {data && SLOTS.map((i) => {
        const theme = themeAt(data, i, today);
        const wide = open === i;
        return (
          <div key={i} role="group" aria-label={`スイッチ${i + 1}`} style={{ borderTop: `1px solid ${LINE}` }}>
            <button type="button" aria-expanded={wide} aria-label={`スイッチ${i + 1} ${theme?.mark ?? "空き"}`} onClick={() => setOpen(wide ? null : i)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 50, padding: 0, background: "transparent", border: "none", textAlign: "left" }}>
              <Chip mark={theme?.mark ?? ""} />
              {theme ? <Name theme={theme} show={show} /> : <span style={{ flex: 1, fontSize: "0.82rem", color: TEXT_MUTED }}>空き</span>}
              <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>{wide ? "閉じる" : theme ? "変える" : "使う"}</span>
            </button>
            {wide && <Edit key={theme?.id ?? 0} theme={theme} past={pastThemes(data, today).map((t) => ({ theme: t, days: onCount(data, t.id) }))} show={show} onFix={(x) => theme && save((s) => fixTheme(s, theme.id, x))} onNew={(x) => save((s) => newTheme(s, i, x, today))} onPut={(id) => save((s) => putTheme(s, i, id, today))} />}
          </div>
        );
      })}
      {error && <p style={{ ...errorTextStyle, margin: "4px 0 10px" }}>{error}</p>}
    </div>
  );
};

export default SwitchSettingsCard;
